-- Link safety: one verdict per final URL (after short links are expanded), shared by everyone who saves it.
-- Written only by the link-preview and link-enrich functions (service role). The app reads it through link_verdicts().

create table public.link_checks (
  final_url text primary key,
  verdict text not null check (verdict in ('safe', 'warning', 'danger', 'unknown')),
  -- Plain-language reasons, shown under the shield in the app.
  reasons text[] not null default '{}',
  -- Separate from the verdict: adult sites aren't dangerous, people just may not want to see them.
  adult boolean not null default false,
  checked_at timestamptz not null default now(),
  first_seen_at timestamptz not null default now(),
  next_check_at timestamptz not null default now()
);

create index link_checks_next_check_at_idx on public.link_checks (next_check_at);

-- No policies: only the service role, which bypasses RLS, can touch it.
alter table public.link_checks enable row level security;
