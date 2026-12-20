-- Our own adult-site list, on top of Cloudflare's family DNS. A row for example.com covers its subdomains too.
-- Add rows with the SQL editor or `insert into public.adult_domains (domain) values ('example.com');`.
create table public.adult_domains (
  domain text primary key check (domain = lower(domain) and domain not like 'www.%')
);

-- No policies: only the service role reads it.
alter table public.adult_domains enable row level security;
