-- ===========================================================================
-- Home screen: Announcements and Events (admin-managed)
-- ===========================================================================
--
-- announcements  posters in the home carousel. Hidden from home once
--                show_until has passed; still listed under See All → Past.
-- home_events    the home "Events" shelf (title, date, image, descriptions).
--                Named home_events because `events` is already the Forms &
--                Attendance table. Separate from the Vaishnava calendar
--                (vaishnava_events) behind the "Events" tile.
-- home-media     public storage bucket for both sets of images.
--
-- Everyone signed in can read. Only admins (is_admin()) can insert, update
-- or delete — enforced here, not only by hiding buttons in the app.
--
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table if not exists announcements (
  id uuid primary key default gen_random_uuid(),
  -- Optional poster (text-only announcements have none).
  image_url text,
  -- Path inside the home-media bucket, so a replaced or deleted image's
  -- file can be removed too.
  image_path text,
  title text check (title is null or char_length(title) <= 120),
  text text,
  -- Background of a text-only card ("#RRGGBB"). Null = theme colour.
  card_color text check (card_color is null or card_color ~ '^#[0-9A-Fa-f]{6}$'),
  -- Last day (IST) the poster shows on home. Null = until deleted.
  show_until date,
  created_by uuid references devotees(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Databases that ran an earlier version of this file had the image required.
alter table announcements alter column image_url drop not null;
alter table announcements alter column image_path drop not null;
-- ...and had no card colour.
alter table announcements add column if not exists card_color text
  check (card_color is null or card_color ~ '^#[0-9A-Fa-f]{6}$');

create index if not exists announcements_created_at_idx on announcements (created_at desc);

create table if not exists home_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  event_date date not null,
  -- Optional wall-clock IST "HH:MM".
  event_time text check (event_time is null or event_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  short_description text not null check (char_length(btrim(short_description)) between 1 and 200),
  full_description text not null check (char_length(btrim(full_description)) > 0),
  image_url text,
  image_path text,
  created_by uuid references devotees(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists home_events_event_date_idx on home_events (event_date);

-- updated_at on every edit.
create or replace function touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists announcements_touch on announcements;
create trigger announcements_touch before update on announcements
  for each row execute function touch_updated_at();

drop trigger if exists home_events_touch on home_events;
create trigger home_events_touch before update on home_events
  for each row execute function touch_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Row-level security: read for signed-in devotees, write for admins
-- ---------------------------------------------------------------------------

alter table announcements enable row level security;
alter table home_events enable row level security;

drop policy if exists announcements_select on announcements;
create policy announcements_select on announcements
  for select using (is_admin() or auth.uid() is not null);
drop policy if exists announcements_insert on announcements;
create policy announcements_insert on announcements
  for insert with check (is_admin());
drop policy if exists announcements_update on announcements;
create policy announcements_update on announcements
  for update using (is_admin()) with check (is_admin());
drop policy if exists announcements_delete on announcements;
create policy announcements_delete on announcements
  for delete using (is_admin());

drop policy if exists home_events_select on home_events;
create policy home_events_select on home_events
  for select using (is_admin() or auth.uid() is not null);
drop policy if exists home_events_insert on home_events;
create policy home_events_insert on home_events
  for insert with check (is_admin());
drop policy if exists home_events_update on home_events;
create policy home_events_update on home_events
  for update using (is_admin()) with check (is_admin());
drop policy if exists home_events_delete on home_events;
create policy home_events_delete on home_events
  for delete using (is_admin());

-- Removed devotees are shut out of every table (2026-12-12-devotee-permissions.sql).
drop policy if exists announcements_not_removed on announcements;
create policy announcements_not_removed on announcements
  as restrictive for all to authenticated
  using (not (select is_removed())) with check (not (select is_removed()));
drop policy if exists home_events_not_removed on home_events;
create policy home_events_not_removed on home_events
  as restrictive for all to authenticated
  using (not (select is_removed())) with check (not (select is_removed()));

-- ---------------------------------------------------------------------------
-- 3. Storage: home-media bucket, public read, admin-only writes
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('home-media', 'home-media', true, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists home_media_public_read on storage.objects;
create policy home_media_public_read on storage.objects
  for select using (bucket_id = 'home-media');

drop policy if exists home_media_admin_insert on storage.objects;
create policy home_media_admin_insert on storage.objects
  for insert with check (bucket_id = 'home-media' and is_admin());

drop policy if exists home_media_admin_update on storage.objects;
create policy home_media_admin_update on storage.objects
  for update using (bucket_id = 'home-media' and is_admin());

drop policy if exists home_media_admin_delete on storage.objects;
create policy home_media_admin_delete on storage.objects
  for delete using (bucket_id = 'home-media' and is_admin());
