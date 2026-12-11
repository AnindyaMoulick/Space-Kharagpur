-- SUPERSEDED by 2026-08-12-video-sections.sql, which puts classes_insert
-- back to admin-only (`is_admin() and created_by = auth.uid()`) as part of
-- making the Video section admin-managed like Audio. Kept for the history
-- of a live project that already ran it; do not run it on a fresh one.
--
-- Any signed-in devotee can add a class, not just admins.
--
-- Only INSERT opens up. Update and delete stay admin-only on purpose:
-- `classes` has no created_by column, so there's no way to tell "my own
-- upload" from anyone else's, and a per-row owner check is what a
-- devotee-facing delete would need to avoid letting one devotee remove
-- another's class. Admins still remove anything, from the same Delete
-- button as before.
--
-- Same shape as the darshans_insert policy (see 2026-08-07-add-deity-darshan.sql):
-- contributing is open to devotees, moderating isn't.
--
-- Run this once in the Supabase SQL editor for the live project.

drop policy if exists classes_insert on classes;
create policy classes_insert on classes
  for insert with check (auth.uid() is not null);
