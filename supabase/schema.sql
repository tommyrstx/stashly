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

-- Counts wrong passcodes (single row). Only reachable through the two functions below.
create table if not exists public.login_throttle (
  id             int primary key default 1 check (id = 1),
  failed         int not null default 0,
  locked_until   timestamptz
);
insert into public.login_throttle (id) values (1) on conflict do nothing;
alter table public.login_throttle enable row level security;

create or replace function public.login_gate()
returns timestamptz
language sql security definer set search_path = public
as $$
  select case when locked_until > now() then locked_until else null end from login_throttle where id = 1;
$$;

create or replace function public.login_record(success boolean)
returns timestamptz
language plpgsql security definer set search_path = public
as $$
declare
  result timestamptz;
begin
  if success then
    -- Only a signed-in session may clear the counter, so it can't be reset from outside.
    if auth.uid() is null then
      raise exception 'not signed in';
    end if;
    update login_throttle set failed = 0, locked_until = null where id = 1;
    return null;
  end if;
  update login_throttle
     set failed = case when failed + 1 >= 5 then 0 else failed + 1 end,
         locked_until = case when failed + 1 >= 5 then now() + interval '15 minutes' else locked_until end
   where id = 1
  returning case when locked_until > now() then locked_until else null end into result;
  return result;
end;
$$;

revoke all on function public.login_gate() from public;
revoke all on function public.login_record(boolean) from public;
grant execute on function public.login_gate() to anon, authenticated;
grant execute on function public.login_record(boolean) to anon, authenticated;

-- Wishlist categories (your own list).
create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 40),
  position    int not null default 0,
  created_at  timestamptz not null default now()
);
create unique index if not exists categories_user_name_idx on public.categories (user_id, lower(name));
alter table public.categories enable row level security;
drop policy if exists "own categories" on public.categories;
create policy "own categories" on public.categories
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.items add column if not exists category_id uuid references public.categories (id) on delete set null;
alter table public.items add column if not exists priority_locked boolean not null default false;
create index if not exists items_category_idx on public.items (category_id);

-- Small copies of Wishlist product pictures (some shops' image links expire after an hour).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('thumbs', 'thumbs', true, 512000, array['image/jpeg','image/png','image/webp','image/gif','image/avif'])
on conflict (id) do update set public = true, file_size_limit = 512000;
drop policy if exists "thumbs: owner writes" on storage.objects;
create policy "thumbs: owner writes" on storage.objects for insert to authenticated
  with check (bucket_id = 'thumbs' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "thumbs: owner updates" on storage.objects;
create policy "thumbs: owner updates" on storage.objects for update to authenticated
  using (bucket_id = 'thumbs' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "thumbs: owner deletes" on storage.objects;
create policy "thumbs: owner deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'thumbs' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "thumbs: owner reads" on storage.objects;
create policy "thumbs: owner reads" on storage.objects for select to authenticated
  using (bucket_id = 'thumbs' and (storage.foldername(name))[1] = auth.uid()::text);
