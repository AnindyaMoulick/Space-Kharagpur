-- YouTube auto-sync for the Classes section.
--
-- New uploads on the SPACE Kharagpur YouTube channel become Video-tab
-- classes on their own, and items in one designated YouTube playlist
-- become Audio-tab tracks, without an admin pasting anything by hand. The
-- actual fetching lives in the "sync-youtube" edge function
-- (supabase/functions/sync-youtube/); this migration only adds the columns
-- and bookkeeping table that function writes through.
--
-- Design notes worth knowing before changing any of this:
--
--   * `source` distinguishes rows an admin typed in ('manual') from rows
--     the sync created ('youtube'). Manual rows are never touched by the
--     sync, so the existing "add manually" flow keeps working untouched.
--
--   * `hidden` exists because a hard delete can't stick for synced rows —
--     the video is still on the channel, so the next sync would insert it
--     right back. Admin "Delete" on a synced row sets hidden = true
--     instead, and the sync only ever inserts youtube_ids it has never
--     seen (hidden ones included), so a hidden row stays hidden forever.
--     Manual rows are still hard-deleted; nothing re-creates those.
--
--   * There's no separate published-at column: synced rows get their
--     `created_at` set to the video's YouTube publish time, so the
--     existing "order by created_at desc" listings interleave synced and
--     manual entries in true chronological order for free.
--
-- Run this once in the Supabase SQL editor for the live project.

-- classes ------------------------------------------------------------

alter table classes
  add column if not exists source text not null default 'manual'
    check (source in ('manual', 'youtube')),
  add column if not exists hidden boolean not null default false;

-- Partial (source = 'youtube') rather than a plain unique index: two
-- manually added classes pointing at the same video is a legitimate,
-- pre-existing situation this migration shouldn't start rejecting. The
-- sync itself never relies on ON CONFLICT — it reads the existing ids and
-- inserts only what's missing — so this index is purely a safety net
-- against a double-run racing itself.
create unique index if not exists classes_youtube_source_id_key
  on classes (youtube_id)
  where source = 'youtube';

create index if not exists classes_hidden_idx on classes (hidden);

-- audio_folders -------------------------------------------------------

alter table audio_folders
  add column if not exists source text not null default 'manual'
    check (source in ('manual', 'youtube')),
  -- Set only on the one folder that mirrors the designated YouTube audio
  -- playlist; the sync finds "its" folder by this id, so renaming the
  -- folder in the app doesn't break the link.
  add column if not exists youtube_playlist_id text;

create unique index if not exists audio_folders_youtube_playlist_id_key
  on audio_folders (youtube_playlist_id)
  where youtube_playlist_id is not null;

-- audio_tracks --------------------------------------------------------

alter table audio_tracks
  add column if not exists source text not null default 'manual'
    check (source in ('manual', 'youtube')),
  add column if not exists youtube_id text,
  add column if not exists hidden boolean not null default false;

-- A YouTube-sourced track has no file in the storage bucket — it streams
-- from YouTube — so storage_path has to become nullable, with a check
-- making sure every row still carries exactly one playable reference.
alter table audio_tracks alter column storage_path drop not null;

alter table audio_tracks drop constraint if exists audio_tracks_playable_check;
alter table audio_tracks add constraint audio_tracks_playable_check check (
  (source = 'manual' and storage_path is not null and youtube_id is null)
  or (source = 'youtube' and youtube_id is not null and storage_path is null)
);

create unique index if not exists audio_tracks_youtube_id_key
  on audio_tracks (youtube_id)
  where youtube_id is not null;

create index if not exists audio_tracks_hidden_idx on audio_tracks (hidden);

-- youtube_sync_state --------------------------------------------------

-- Single-row bookkeeping table. Two jobs: it caches the channel's uploads
-- playlist id (so every run doesn't spend a quota unit re-resolving it),
-- and it records last_run_at, which is what lets the app fire a sync on
-- opening the Classes screen without hammering the YouTube API — the
-- function returns early if the previous run was recent.
create table if not exists youtube_sync_state (
  id integer primary key default 1 check (id = 1),
  uploads_playlist_id text,
  last_run_at timestamptz,
  last_success_at timestamptz,
  last_status text,
  last_error text,
  videos_added integer not null default 0,
  audio_added integer not null default 0
);

insert into youtube_sync_state (id) values (1) on conflict (id) do nothing;

alter table youtube_sync_state enable row level security;

-- Readable by any signed-in devotee (the Classes screen shows "Updated
-- <time>" from it); writes are the edge function's alone, which uses the
-- service role key and so bypasses RLS entirely — hence no write policy.
drop policy if exists youtube_sync_state_select on youtube_sync_state;
create policy youtube_sync_state_select on youtube_sync_state
  for select using (auth.uid() is not null);
