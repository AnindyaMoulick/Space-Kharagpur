-- Audio library: admin-uploaded audio files, optionally grouped into
-- folders, browsable by everyone. Same admin-writes/everyone-reads shape
-- as the `classes` table (see supabase/schema.sql), plus a storage bucket
-- since audio is an actual uploaded file, not just a link like YouTube
-- classes are.
--
-- Run this once in the Supabase SQL editor for the live project.

create table if not exists audio_folders (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists audio_tracks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  -- Ungrouped ("Add audio" with no folder chosen) is folder_id null, not a
  -- special sentinel row — deleting a folder ungroups its tracks rather
  -- than deleting them (on delete set null, not cascade).
  folder_id uuid references audio_folders (id) on delete set null,
  storage_path text not null,
  created_at timestamptz not null default now()
);

create index if not exists audio_tracks_folder_id_idx on audio_tracks (folder_id);

alter table audio_folders enable row level security;
alter table audio_tracks enable row level security;

drop policy if exists audio_folders_select on audio_folders;
create policy audio_folders_select on audio_folders
  for select using (auth.uid() is not null);

drop policy if exists audio_folders_insert on audio_folders;
create policy audio_folders_insert on audio_folders
  for insert with check (is_admin());

drop policy if exists audio_folders_update on audio_folders;
create policy audio_folders_update on audio_folders
  for update using (is_admin());

drop policy if exists audio_folders_delete on audio_folders;
create policy audio_folders_delete on audio_folders
  for delete using (is_admin());

drop policy if exists audio_tracks_select on audio_tracks;
create policy audio_tracks_select on audio_tracks
  for select using (auth.uid() is not null);

drop policy if exists audio_tracks_insert on audio_tracks;
create policy audio_tracks_insert on audio_tracks
  for insert with check (is_admin());

drop policy if exists audio_tracks_update on audio_tracks;
create policy audio_tracks_update on audio_tracks
  for update using (is_admin());

drop policy if exists audio_tracks_delete on audio_tracks;
create policy audio_tracks_delete on audio_tracks
  for delete using (is_admin());

-- Storage: a public bucket (same call as avatars — public read is simplest
-- for in-app streaming via a plain URL, no signed-URL plumbing needed),
-- but unlike avatars' per-owner-folder policies, writes are admin-only
-- since this is shared library content, not something each devotee owns.
insert into storage.buckets (id, name, public)
values ('audio', 'audio', true)
on conflict (id) do nothing;

drop policy if exists audio_public_read on storage.objects;
create policy audio_public_read on storage.objects
  for select using (bucket_id = 'audio');

drop policy if exists audio_admin_insert on storage.objects;
create policy audio_admin_insert on storage.objects
  for insert with check (bucket_id = 'audio' and is_admin());

drop policy if exists audio_admin_update on storage.objects;
create policy audio_admin_update on storage.objects
  for update using (bucket_id = 'audio' and is_admin());

drop policy if exists audio_admin_delete on storage.objects;
create policy audio_admin_delete on storage.objects
  for delete using (bucket_id = 'audio' and is_admin());
