-- Fixes "Save changes" doing nothing on the profile page: the live
-- devotees table was missing the gender column entirely, so every profile
-- update failed with 42703 (handleSave always sends gender, since the Save
-- button requires it to be set to even enable). Same schema-drift pattern
-- as 2026-08-05-fix-comments-and-admin-messages.sql — see docs/follow-up.md.
--
-- Confirmed via anon-key REST probe (2026-08-05):
--   devotees.gender -> 42703 "column devotees.gender does not exist"
--   (every other devotees column checked out fine)
--
-- Side effect this also explains: fetchOrCreateDevotee's PGRST204 retry
-- silently drops gender on sign-up when the column is missing, so gender
-- picked at signup has never actually been persisted for anyone yet either.
--
-- Run this once in the Supabase SQL editor for the live project.

alter table devotees
  add column if not exists gender text check (gender in ('male', 'female'));
