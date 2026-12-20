-- Rechecks: every night at 03:00 UTC, queue the links whose next_check_at has come, for link-enrich.
-- How often a link comes back is set when it's checked (nextCheckAt in check.ts): warnings and dangers
-- daily, new links weekly for their first month, older links monthly.
-- The hour of slack keeps a link checked at 03:02 yesterday from slipping to the night after.
-- shortcut: rows stay after everyone deletes the link, so they keep being rechecked; prune them once links sync to the server.
select cron.schedule('queue-link-rechecks', '0 3 * * *', $$
  select pgmq.send_batch('link_checks', array_agg(jsonb_build_object('url', final_url, 'recheck', true)))
  from public.link_checks
  where next_check_at <= now() + interval '1 hour'
  having count(*) > 0;
$$);
