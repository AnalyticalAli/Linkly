-- Linkly library: links, folders and which folder holds which link. One row per user's record.
-- Columns are the snake_case form of Link and Folder in linkly-app/src/data/types.ts
-- (Link.folderIds lives in link_folders). Times are timestamptz; the app uses epoch milliseconds.

create table public.folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  color text not null check (color in ('peach', 'butter', 'mint', 'sky', 'lilac', 'rose', 'stone')),
  -- Manual order on Home. Not in the app's Folder type yet; folders are sorted by created_at there.
  position int not null default 0,
  created_at timestamptz not null default now(),
  -- Target of link_folders' owner-checking foreign key.
  unique (id, user_id)
);

create table public.links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  url text not null,
  normalized_url text not null,
  preview jsonb,
  preview_status text not null default 'pending' check (preview_status in ('pending', 'ready', 'partial', 'failed')),
  title_override text,
  type text not null check (type in ('repo', 'video', 'design', 'article', 'doc', 'website')),
  status text not null default 'to_read' check (status in ('to_read', 'in_use', 'done')),
  archived boolean not null default false,
  note text not null default '',
  tags text[] not null default '{}',
  source text not null check (source in ('share_sheet', 'paste', 'clipboard')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_opened_at timestamptz,
  review_after timestamptz,
  remind_at timestamptz,
  -- Also serves as the user_id index for links (user_id is its first column).
  unique (user_id, normalized_url),
  unique (id, user_id)
);

create table public.link_folders (
  link_id uuid not null,
  folder_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (link_id, folder_id),
  -- Including user_id means a row can only join a link and a folder that both belong to its owner.
  foreign key (link_id, user_id) references public.links (id, user_id) on delete cascade,
  foreign key (folder_id, user_id) references public.folders (id, user_id) on delete cascade
);

create index folders_user_id_idx on public.folders (user_id);
create index link_folders_user_id_idx on public.link_folders (user_id);
-- The primary key covers lookups by link_id; this one serves "links in a folder" and folder deletes.
create index link_folders_folder_id_idx on public.link_folders (folder_id);
create index links_tags_idx on public.links using gin (tags);

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger links_set_updated_at before update on public.links
for each row execute function public.set_updated_at();

-- Row level security: each signed-in user sees and changes only their own rows.
-- (select auth.uid()) is evaluated once per query instead of once per row.
alter table public.links enable row level security;
alter table public.folders enable row level security;
alter table public.link_folders enable row level security;

create policy "Users read their links" on public.links for select to authenticated using (user_id = (select auth.uid()));
create policy "Users add their links" on public.links for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users change their links" on public.links for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users delete their links" on public.links for delete to authenticated using (user_id = (select auth.uid()));

create policy "Users read their folders" on public.folders for select to authenticated using (user_id = (select auth.uid()));
create policy "Users add their folders" on public.folders for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users change their folders" on public.folders for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users delete their folders" on public.folders for delete to authenticated using (user_id = (select auth.uid()));

create policy "Users read their link folders" on public.link_folders for select to authenticated using (user_id = (select auth.uid()));
create policy "Users add their link folders" on public.link_folders for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Users change their link folders" on public.link_folders for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users delete their link folders" on public.link_folders for delete to authenticated using (user_id = (select auth.uid()));
