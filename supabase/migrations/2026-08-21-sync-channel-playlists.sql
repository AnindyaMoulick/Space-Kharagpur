-- Channel playlists become sections on their own.
--
-- Until now a section only filled itself if an admin created it by hand and
-- pasted a playlist id into it. Everything the channel published outside
-- those few playlists landed in "Unsorted". This migration is the database
-- half of making the sync discover the playlists itself: one tap of "Sync
-- now" walks playlists.list for the channel, creates a section per playlist
-- it has never seen, and then fills all of them the way it always did.
--
-- The only new column is `source`, and it exists to answer one question:
-- may the sync rename this section? A section an admin typed is theirs, and
-- a playlist renamed on YouTube must not overwrite it. Sections that
-- already carry a playlist id were mapped by hand, so the default of
-- 'manual' is the correct answer for every existing row.
--
-- Run this once in the Supabase SQL editor for the live project.

alter table class_sections
  add column if not exists source text not null default 'manual';

alter table class_sections drop constraint if exists class_sections_source_check;
alter table class_sections
  add constraint class_sections_source_check check (source in ('manual', 'youtube'));

-- Which playlists the discovery pass has already turned into sections is
-- read off class_sections itself (via the existing unique index on
-- youtube_playlist_id), so there is no second table to keep in step.
comment on column class_sections.source is
  'manual = an admin made this section; youtube = the sync created it from a channel playlist. Only youtube sections are ever renamed by the sync, and only while updated_at still equals created_at.';
