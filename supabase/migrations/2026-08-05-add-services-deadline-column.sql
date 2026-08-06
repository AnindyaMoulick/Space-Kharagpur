-- Fixes "Create seva" doing nothing on the New Seva screen: the live
-- services table was missing the deadline column entirely, so every create
-- (and edit) failed with 42703 — the form always sends deadline (null when
-- left blank), same "always-included field breaks the whole insert" shape
-- as the devotees.gender fix earlier today. Same schema-drift pattern —
-- see docs/follow-up.md ("deadline/completion tracking" was one of the
-- pieces added piecemeal via chat, never applied to the live DB).
--
-- Confirmed via anon-key REST probe (2026-08-05):
--   services.deadline -> 42703 "column services.deadline does not exist"
--   (every other services column checked out fine)
--
-- Run this once in the Supabase SQL editor for the live project.

alter table services
  add column if not exists deadline timestamptz;
