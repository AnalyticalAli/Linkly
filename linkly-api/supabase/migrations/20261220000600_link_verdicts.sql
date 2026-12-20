-- The app asks for the current verdicts of its own links' final URLs, to pick up rechecks and checks
-- link-enrich finished later. It only answers for URLs the caller sends, so nobody can list what others saved.
create function public.link_verdicts(urls text[]) returns table (final_url text, verdict text, reasons text[], adult boolean)
language sql stable security definer set search_path = '' as $$
  select c.final_url, c.verdict, c.reasons, c.adult
  from public.link_checks c
  where c.final_url = any (urls[1:2000]);
$$;

revoke execute on function public.link_verdicts(text[]) from public, anon;
grant execute on function public.link_verdicts(text[]) to authenticated;
