-- Stashly database schema. Run this once in the Supabase SQL editor.

create table if not exists public.items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  section     text not null check (section in ('wishlist', 'places', 'vault')),
  url         text not null,
  title       text not null default '',
  description text,
  image_url   text,
  site_name   text,
  domain      text,
  -- wishlist
  price       text,
  priority    text check (priority in ('now', 'grab', 'plan', 'someday')),
  need_by     date,
  -- places
  category    text,
  city        text,
  area        text,
  address     text,
  lat         double precision,
  lng         double precision,
  -- vault
  platform    text,
  created_at  timestamptz not null default now()
);

create index if not exists items_user_section_idx on public.items (user_id, section, created_at desc);

create table if not exists public.settings (
  user_id          uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  pin_hash         text,
  failed_attempts  int not null default 0,
  locked_until     timestamptz
);

-- Row level security: every row belongs to exactly one user, and only that user can touch it.
alter table public.items enable row level security;
alter table public.settings enable row level security;

drop policy if exists "own items" on public.items;
create policy "own items" on public.items
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own settings" on public.settings;
create policy "own settings" on public.settings
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
