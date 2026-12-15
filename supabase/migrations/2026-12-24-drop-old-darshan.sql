-- Removes the old in-app Darshan system.
--
-- Darshan photos now come straight from the public "SPACE Darshan" Google
-- Drive folder (apps/mobile/src/hooks/useDriveDarshan.ts), so the app no
-- longer reads or writes any of this. Kept: darshan_schedule in app_settings,
-- the manage_darshan permission (it edits the schedule) and
-- devotees.darshan_notifications_enabled.
--
-- Drops data for good. Safe to run more than once, and on a database where
-- the Drive migration (2026-08-11-add-darshan-drive-storage.sql) never ran.
--
-- The darshan-images bucket itself can't be deleted from SQL (Supabase
-- blocks direct deletes on storage tables): empty and delete it in
-- Dashboard > Storage.

-- 1. Push trigger from supabase/darshan-push.sql
do $$
begin
  if to_regclass('public.darshans') is not null then
    drop trigger if exists darshans_notify_on_publish on darshans;
  end if;
end $$;
drop function if exists notify_darshan_published();

-- 2. Tables (policies, indexes and the realtime publication entry go with them)
drop table if exists darshan_favorites;
drop table if exists drive_orphans;
drop table if exists drive_folders;
drop table if exists darshans;

-- 3. darshan-images storage policies
drop policy if exists darshan_images_public_read on storage.objects;
drop policy if exists darshan_images_owner_insert on storage.objects;
drop policy if exists darshan_images_owner_or_admin_update on storage.objects;
drop policy if exists darshan_images_owner_or_admin_delete on storage.objects;
