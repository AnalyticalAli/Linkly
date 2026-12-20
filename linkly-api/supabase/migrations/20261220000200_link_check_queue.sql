-- Slow safety checks: link-preview answers within 8 seconds and queues whatever didn't finish
-- (Supabase Queues, i.e. pgmq). pg_cron calls the link-enrich function every minute while the queue has work.
--
-- Before this runs, put two secrets in Vault (SQL editor), and the same enrich secret in the functions:
--   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
--   select vault.create_secret('<long random string>', 'enrich_secret');
--   supabase secrets set ENRICH_SECRET=<the same string>

create extension if not exists pgmq;
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

select pgmq.create('link_checks');

-- recheck: true skips the 24-hour cache (nightly rechecks); false lets a fresh cached answer stand.
create function public.enqueue_link_check(final_url text, recheck boolean default false) returns void
language sql security definer set search_path = '' as $$
  select pgmq.send('link_checks', jsonb_build_object('url', final_url, 'recheck', recheck));
$$;

-- Hidden for 5 minutes once read, so a worker that dies mid-check gives it back.
create function public.read_link_checks(n int) returns table (msg_id bigint, read_ct int, url text, recheck boolean)
language sql security definer set search_path = '' as $$
  select msg_id, read_ct, message->>'url', coalesce((message->>'recheck')::boolean, false)
  from pgmq.read('link_checks', 300, n);
$$;

create function public.delete_link_check(msg_id bigint) returns void
language sql security definer set search_path = '' as $$
  select pgmq.delete('link_checks', msg_id);
$$;

-- Only the functions, as service role, may use the queue.
revoke execute on function public.enqueue_link_check(text, boolean), public.read_link_checks(int), public.delete_link_check(bigint) from public, anon, authenticated;
grant execute on function public.enqueue_link_check(text, boolean), public.read_link_checks(int), public.delete_link_check(bigint) to service_role;

select cron.schedule('link-enrich', '* * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/link-enrich',
    headers := jsonb_build_object('content-type', 'application/json', 'x-enrich-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'enrich_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  )
  where exists (select 1 from pgmq.q_link_checks where vt <= now());
$$);
