-- devotees uses column-level privileges: signed-in users may only write the
-- columns granted to them (is_admin, removed_at, removed_by stay locked).
-- 2026-12-25-yatra-registration.sql added date_of_birth and spiritual_guide
-- without grants, so saving them from Profile failed. Safe to run again.
grant insert (date_of_birth, spiritual_guide) on devotees to authenticated;
grant update (date_of_birth, spiritual_guide) on devotees to authenticated;
