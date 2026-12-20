-- link-preview allows 60 previews an hour per device (the app's x-device-id, or the caller's IP).
-- shortcut: fixed clock-hour windows, so a burst across the hour can reach 120; use a sliding window if that matters.
create table public.preview_hits (
  device text not null,
  hour timestamptz not null,
  hits int not null default 1,
  primary key (device, hour)
);

-- No policies: only the service role counts.
alter table public.preview_hits enable row level security;

create function public.hit_preview(p_device text) returns int
language sql security definer set search_path = '' as $$
  insert into public.preview_hits (device, hour) values (p_device, date_trunc('hour', now()))
  on conflict (device, hour) do update set hits = public.preview_hits.hits + 1
  returning hits;
$$;

revoke execute on function public.hit_preview(text) from public, anon, authenticated;
grant execute on function public.hit_preview(text) to service_role;

select cron.schedule('prune-preview-hits', '17 * * * *', $$
  delete from public.preview_hits where hour < now() - interval '2 hours';
$$);
