-- Track who added a class, so a devotee can remove their own upload
-- without being able to remove anyone else's.
--
-- NOTE: the created_by *column* is still in use — it records which admin
-- added a class — but the two policies below are superseded by
-- 2026-08-12-video-sections.sql, which makes adding and deleting a class
-- admin-only along with the rest of the Video section. Kept for the history
-- of a live project that already ran it.
--
-- Supersedes the insert policy from 2026-08-10-allow-devotee-class-uploads.sql
-- (which only opened inserts up); this replaces it with one that also
-- pins created_by to the caller, the same shape darshans_insert uses.
--
-- Existing rows keep created_by null — they predate the column, so nobody
-- owns them and only admins can remove them. Sync-created rows are null
-- for the same reason: the edge function runs as the service role, which
-- isn't a devotee, and those are admin-moderated anyway (they hide rather
-- than delete — see 2026-08-10-add-youtube-sync.sql).
--
-- Run this once in the Supabase SQL editor for the live project.

alter table classes
  add column if not exists created_by uuid references devotees (id) on delete set null;

create index if not exists classes_created_by_idx on classes (created_by);

-- Insert: any signed-in devotee, but only claiming themselves as the
-- author. Without the created_by check a devotee could post a class under
-- someone else's name — and then not be able to delete it themselves.
drop policy if exists classes_insert on classes;
create policy classes_insert on classes
  for insert with check (auth.uid() is not null and created_by = auth.uid());

-- Delete: admins, plus a devotee's own uploads. Rows with created_by null
-- (pre-existing and YouTube-synced ones) match nobody, so they stay
-- admin-only, which is what the null means here.
drop policy if exists classes_delete on classes;
create policy classes_delete on classes
  for delete using (is_admin() or created_by = auth.uid());

-- Update stays admin-only and is deliberately not touched: it's what backs
-- hiding a synced class, and nothing in the app lets a devotee edit a class
-- after posting it.
