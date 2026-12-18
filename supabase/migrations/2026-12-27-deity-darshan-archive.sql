-- ===========================================================================
-- Deity Darshan Archive, Likes & Featured Festival Albums (Google Drive)
-- ===========================================================================
--
-- ALL Darshan photographs live in Google Drive — NO Supabase Storage bucket
-- is used. Postgres stores only lightweight metadata and per-devotee likes:
--
--   darshan_albums       Festival / featured albums pointing to a public
--                        Google Drive folder (`drive_folder_id`), indexed by
--                        `festival_id`, `festival_date`, and `is_featured`.
--   darshan_daily_links  Optional per-date Drive folder mapping or title/
--                        caption override, indexed by `darshan_date`.
--                        (By default daily darshans load automatically from
--                        YYYY-MM-DD folders inside the configured Drive root.)
--   darshan_likes        Per-devotee likes keyed by Google Drive `drive_file_id`,
--                        with `darshan_like_counts(text[])` returning total
--                        likes per photo across all devotees.
--
-- RBAC:
--   - All signed-in (non-removed) devotees can read albums/links and
--     like/unlike any Drive darshan photo.
--   - Only admins and devotees granted `manage_darshan` can create, edit,
--     or delete albums and daily folder links (enforced via RLS).
--
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table if not exists darshan_albums (
  id uuid primary key default gen_random_uuid(),
  -- Optional slug/key for festival lookup (e.g. 'radhastami-2026').
  festival_id text check (festival_id is null or char_length(btrim(festival_id)) between 1 and 80),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '',
  -- Optional festival date (IST, YYYY-MM-DD).
  festival_date date,
  -- Public Google Drive folder ID holding all photos for this album.
  drive_folder_id text not null check (char_length(btrim(drive_folder_id)) between 1 and 160),
  -- Optional Google Drive file ID for the card cover; null = first photo in drive_folder_id.
  cover_drive_file_id text check (cover_drive_file_id is null or char_length(btrim(cover_drive_file_id)) between 1 and 160),
  badge_label text not null default 'Deity Darshan' check (char_length(btrim(badge_label)) between 1 and 40),
  is_featured boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid references devotees(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists darshan_albums_featured_idx
  on darshan_albums (is_featured, sort_order asc, festival_date desc nulls last, created_at desc);
create index if not exists darshan_albums_festival_id_idx
  on darshan_albums (festival_id) where festival_id is not null;
create index if not exists darshan_albums_festival_date_idx
  on darshan_albums (festival_date desc nulls last);

create table if not exists darshan_daily_links (
  -- Daily darshan calendar date (IST, YYYY-MM-DD).
  darshan_date date primary key,
  -- Public Google Drive folder ID containing that day's darshan photos.
  drive_folder_id text not null check (char_length(btrim(drive_folder_id)) between 1 and 160),
  title text check (title is null or char_length(title) <= 120),
  caption text,
  created_by uuid references devotees(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists darshan_daily_links_date_desc_idx
  on darshan_daily_links (darshan_date desc);

create table if not exists darshan_likes (
  devotee_id uuid not null references devotees(id) on delete cascade default auth.uid(),
  -- Google Drive file ID of the liked darshan photograph.
  drive_file_id text not null check (char_length(btrim(drive_file_id)) between 1 and 160),
  -- Lightweight context for displaying the photo on the Favorites screen.
  darshan_date date,
  album_id uuid references darshan_albums(id) on delete set null,
  photo_name text,
  created_at timestamptz not null default now(),
  primary key (devotee_id, drive_file_id)
);

create index if not exists darshan_likes_file_idx on darshan_likes (drive_file_id);
create index if not exists darshan_likes_devotee_created_idx on darshan_likes (devotee_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 2. Triggers: updated_at
-- ---------------------------------------------------------------------------

create or replace function touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists darshan_albums_touch on darshan_albums;
create trigger darshan_albums_touch before update on darshan_albums
  for each row execute function touch_updated_at();

drop trigger if exists darshan_daily_links_touch on darshan_daily_links;
create trigger darshan_daily_links_touch before update on darshan_daily_links
  for each row execute function touch_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Helper RPCs
-- ---------------------------------------------------------------------------

-- Aggregate like counts for a batch of Google Drive file IDs without exposing
-- individual devotee rows.
create or replace function darshan_like_counts(file_ids text[])
returns table (drive_file_id text, likes_count bigint)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or is_removed() then
    return;
  end if;
  return query
    select dl.drive_file_id, count(*)::bigint as likes_count
    from darshan_likes dl
    where dl.drive_file_id = any(file_ids)
    group by dl.drive_file_id;
end;
$$;
grant execute on function darshan_like_counts(text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Row-level security
-- ---------------------------------------------------------------------------

alter table darshan_albums enable row level security;
alter table darshan_daily_links enable row level security;
alter table darshan_likes enable row level security;

-- darshan_albums: authenticated devotees read; manage_darshan writes.
drop policy if exists darshan_albums_select on darshan_albums;
create policy darshan_albums_select on darshan_albums
  for select to authenticated
  using (auth.uid() is not null);

drop policy if exists darshan_albums_insert on darshan_albums;
create policy darshan_albums_insert on darshan_albums
  for insert to authenticated
  with check ((select has_permission('manage_darshan')));

drop policy if exists darshan_albums_update on darshan_albums;
create policy darshan_albums_update on darshan_albums
  for update to authenticated
  using ((select has_permission('manage_darshan')))
  with check ((select has_permission('manage_darshan')));

drop policy if exists darshan_albums_delete on darshan_albums;
create policy darshan_albums_delete on darshan_albums
  for delete to authenticated
  using ((select has_permission('manage_darshan')));

-- darshan_daily_links: authenticated devotees read; manage_darshan writes.
drop policy if exists darshan_daily_links_select on darshan_daily_links;
create policy darshan_daily_links_select on darshan_daily_links
  for select to authenticated
  using (auth.uid() is not null);

drop policy if exists darshan_daily_links_insert on darshan_daily_links;
create policy darshan_daily_links_insert on darshan_daily_links
  for insert to authenticated
  with check ((select has_permission('manage_darshan')));

drop policy if exists darshan_daily_links_update on darshan_daily_links;
create policy darshan_daily_links_update on darshan_daily_links
  for update to authenticated
  using ((select has_permission('manage_darshan')))
  with check ((select has_permission('manage_darshan')));

drop policy if exists darshan_daily_links_delete on darshan_daily_links;
create policy darshan_daily_links_delete on darshan_daily_links
  for delete to authenticated
  using ((select has_permission('manage_darshan')));

-- darshan_likes: devotees manage only their own likes.
drop policy if exists darshan_likes_select on darshan_likes;
create policy darshan_likes_select on darshan_likes
  for select to authenticated
  using (devotee_id = auth.uid());

drop policy if exists darshan_likes_insert on darshan_likes;
create policy darshan_likes_insert on darshan_likes
  for insert to authenticated
  with check (devotee_id = auth.uid());

drop policy if exists darshan_likes_delete on darshan_likes;
create policy darshan_likes_delete on darshan_likes
  for delete to authenticated
  using (devotee_id = auth.uid());

-- Removed devotees are shut out everywhere.
drop policy if exists darshan_albums_not_removed on darshan_albums;
create policy darshan_albums_not_removed on darshan_albums
  as restrictive for all to authenticated
  using (not (select is_removed())) with check (not (select is_removed()));

drop policy if exists darshan_daily_links_not_removed on darshan_daily_links;
create policy darshan_daily_links_not_removed on darshan_daily_links
  as restrictive for all to authenticated
  using (not (select is_removed())) with check (not (select is_removed()));

drop policy if exists darshan_likes_not_removed on darshan_likes;
create policy darshan_likes_not_removed on darshan_likes
  as restrictive for all to authenticated
  using (not (select is_removed())) with check (not (select is_removed()));

-- ---------------------------------------------------------------------------
-- 5. Live updates broadcast triggers (when broadcast_live_change exists)
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  if to_regprocedure('broadcast_live_change()') is not null then
    foreach t in array array['darshan_albums', 'darshan_daily_links', 'darshan_likes'] loop
      execute format('drop trigger if exists %I on public.%I', t || '_live', t);
      execute format(
        'create trigger %I after insert or update or delete on public.%I
           for each statement execute function broadcast_live_change()',
        t || '_live', t
      );
    end loop;
  end if;
end $$;

notify pgrst, 'reload schema';
