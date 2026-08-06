-- Fixes "Tap to change photo" doing nothing on the profile page: the live
-- project never had the avatars storage bucket created, so uploadAvatar()
-- always failed with "Bucket not found" before it ever got to updating the
-- devotees row. Same schema-drift pattern as the other 2026-08-05 fixes —
-- see docs/follow-up.md.
--
-- Confirmed via anon-key REST probe (2026-08-05):
--   GET /storage/v1/object/public/avatars/... -> 404 NoSuchBucket
--   GET /storage/v1/bucket/avatars            -> 404 NoSuchBucket
--
-- Run this once in the Supabase SQL editor for the live project.

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists avatars_public_read on storage.objects;
create policy avatars_public_read on storage.objects
  for select using (bucket_id = 'avatars');

drop policy if exists avatars_owner_insert on storage.objects;
create policy avatars_owner_insert on storage.objects
  for insert with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists avatars_owner_update on storage.objects;
create policy avatars_owner_update on storage.objects
  for update using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists avatars_owner_delete on storage.objects;
create policy avatars_owner_delete on storage.objects
  for delete using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
