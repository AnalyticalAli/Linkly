-- Server push: Expo push tokens per phone, sent through Expo's push service (exp.host) by pg_net.
-- Three senders: an alert when a saved link turns dangerous, the Sunday review, and per-link reminders.
-- Unlike the app's local notifications they have no 8-week or 56-reminder limit.
-- They read the server's links table, so they reach a link only once the app syncs it there.

create schema if not exists private;

-- Where a link really goes (after short links), matching link_checks.final_url; and when its reminder was sent.
alter table public.links add column final_url text, add column reminded_at timestamptz;
create index links_final_url_idx on public.links (final_url);
create index links_remind_at_idx on public.links (remind_at) where remind_at is not null;

create table public.push_tokens (
  token text primary key check (token ~ '^Expo(nent)?PushToken\[.+\]$'),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- IANA name, such as Europe/Berlin, so the Sunday review arrives at 9:00 local time.
  time_zone text not null default 'UTC',
  updated_at timestamptz not null default now()
);
create index push_tokens_user_id_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;
create policy "Users read their push tokens" on public.push_tokens for select to authenticated using (user_id = (select auth.uid()));
create policy "Users delete their push tokens" on public.push_tokens for delete to authenticated using (user_id = (select auth.uid()));

-- Adds this phone's token for the signed-in user. A phone has one token, so when someone else signs in
-- on it the token moves to them: the last account on a phone gets its notifications. An unknown time zone becomes UTC.
create function public.register_push_token(p_token text, p_time_zone text) returns void
language sql security definer set search_path = '' as $$
  insert into public.push_tokens (token, user_id, time_zone)
  values (p_token, auth.uid(), coalesce((select name from pg_catalog.pg_timezone_names where name = p_time_zone), 'UTC'))
  on conflict (token) do update set user_id = excluded.user_id, time_zone = excluded.time_zone, updated_at = now();
$$;
revoke execute on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

-- Expo takes up to 100 messages a request.
-- shortcut: receipts aren't read, so tokens of uninstalled apps stay until their user signs out or is deleted; prune on DeviceNotRegistered if the table grows.
create function private.send_push(messages jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  batch jsonb;
begin
  for batch in
    select jsonb_agg(m) from (select m, (row_number() over () - 1) / 100 as n from jsonb_array_elements(messages) as e (m)) s group by n
  loop
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      body := batch,
      headers := '{"content-type": "application/json", "accept": "application/json"}'::jsonb
    );
  end loop;
end;
$$;

-- 1. A saved link turns dangerous on a recheck.
create function private.alert_danger() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.send_push(coalesce((
    select jsonb_agg(jsonb_build_object(
      'to', t.token,
      'title', 'A saved link may be unsafe',
      'body', coalesce(l.title_override, l.preview->>'title', l.url) || ' is now flagged as dangerous. Linkly will ask before opening it.',
      'data', jsonb_build_object('linkId', l.id, 'safety', 'danger'),
      'channelId', 'link-reminders'
    ))
    from public.links l
    join public.push_tokens t on t.user_id = l.user_id
    where new.final_url in (l.final_url, l.url)
  ), '[]'::jsonb));
  return null;
end;
$$;

create trigger link_checks_alert_danger after update of verdict on public.link_checks
for each row when (new.verdict = 'danger' and old.verdict <> 'danger')
execute function private.alert_danger();

-- 2. Sunday 9:00 in each phone's time zone: the weekly review (same rule as dueForReview in the app).
create function private.send_weekly_reviews() returns void
language sql security definer set search_path = '' as $$
  select private.send_push(coalesce(jsonb_agg(jsonb_build_object(
    'to', t.token,
    'title', 'Still want these?',
    'body', case when d.n = 1 then '1 link you saved is still unopened. Keep, snooze or remove it.'
                 else d.n || ' links you saved are still unopened. Keep, snooze or remove them.' end,
    'data', jsonb_build_object('href', '/review'),
    'channelId', 'weekly-review'
  )), '[]'::jsonb))
  from public.push_tokens t
  join lateral (
    select count(*) as n from public.links l
    where l.user_id = t.user_id and not l.archived and l.last_opened_at is null
      and l.created_at <= now() - interval '7 days' and (l.review_after is null or l.review_after <= now())
  ) d on d.n > 0
  where extract(dow from now() at time zone t.time_zone) = 0 and extract(hour from now() at time zone t.time_zone) = 9;
$$;

-- 3. Per-link reminders that came due. Older than a day means they were missed; those aren't sent late.
-- shortcut: marking reminded_at also bumps updated_at through links_set_updated_at; exclude it there if sync treats that as an edit.
create function private.send_link_reminders() returns void
language sql security definer set search_path = '' as $$
  with due as (
    update public.links set reminded_at = now()
    where remind_at <= now() and remind_at > now() - interval '1 day' and not archived
      and (reminded_at is null or reminded_at < remind_at)
    returning id, user_id, url, title_override, preview, note
  )
  select private.send_push(coalesce(jsonb_agg(jsonb_build_object(
    'to', t.token,
    'title', coalesce(due.title_override, due.preview->>'title', due.url),
    'body', coalesce(nullif(due.note, ''), 'You asked to be reminded about this link.'),
    'data', jsonb_build_object('linkId', due.id),
    'channelId', 'link-reminders'
  )), '[]'::jsonb))
  from due join public.push_tokens t on t.user_id = due.user_id;
$$;

revoke all on all functions in schema private from public, anon, authenticated;

select cron.schedule('weekly-review-push', '0 * * * *', 'select private.send_weekly_reviews()');
select cron.schedule('link-reminder-push', '*/5 * * * *', 'select private.send_link_reminders()');
