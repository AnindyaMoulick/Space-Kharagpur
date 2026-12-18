-- Run after the pending migrations. Every row should say true.
-- (The Dashboard editor has cut long scripts short at a $$ block before,
-- so check rather than trusting a green "Success".)

select 'classes.description' as object, exists (
  select 1 from information_schema.columns where table_name = 'classes' and column_name = 'description') as ok
union all select 'classes.search_tsv', exists (
  select 1 from information_schema.columns where table_name = 'classes' and column_name = 'search_tsv')
union all select 'devotees.class_notifications_enabled', exists (
  select 1 from information_schema.columns where table_name = 'devotees' and column_name = 'class_notifications_enabled')
union all select 'classes.removed_at', exists (
  select 1 from information_schema.columns where table_name = 'classes' and column_name = 'removed_at')
union all select 'search_classes skips removed', position('removed_at' in pg_get_functiondef('search_classes(text)'::regprocedure)) > 0
union all select 'devotees.theme', exists (
  select 1 from information_schema.columns where table_name = 'devotees' and column_name = 'theme')
union all select 'permissions table (9 rows)', (select count(*) = 9 from permissions)
union all select 'devotee_permissions table', to_regclass('public.devotee_permissions') is not null
union all select 'devotees.removed_at', exists (
  select 1 from information_schema.columns where table_name = 'devotees' and column_name = 'removed_at')
union all select 'devotees.role dropped', not exists (
  select 1 from information_schema.columns where table_name = 'devotees' and column_name = 'role')
union all select 'my_permissions()', to_regprocedure('my_permissions()') is not null
union all select 'remove_devotee()', to_regprocedure('remove_devotee(uuid)') is not null
union all select 'check_in() uses permissions', position('manage_prasadam' in pg_get_functiondef('check_in(text,text,uuid)'::regprocedure)) > 0
union all select 'removed-devotee rule on events', exists (
  select 1 from pg_policies where tablename = 'events' and policyname = 'events_not_removed')
-- 2026-12-25-yatra-registration.sql
union all select 'devotees.date_of_birth', exists (
  select 1 from information_schema.columns where table_name = 'devotees' and column_name = 'date_of_birth')
union all select 'devotees.spiritual_guide', exists (
  select 1 from information_schema.columns where table_name = 'devotees' and column_name = 'spiritual_guide')
union all select 'yatras.fee_per_person', exists (
  select 1 from information_schema.columns where table_name = 'yatras' and column_name = 'fee_per_person')
union all select 'yatra tables', to_regclass('public.family_links') is not null
  and to_regclass('public.yatra_registrations') is not null and to_regclass('public.yatra_rooms') is not null
  and to_regclass('public.room_assignments') is not null and to_regclass('public.train_tickets') is not null
  and to_regclass('public.ticket_passengers') is not null
union all select 'yatra_registration_counts()', to_regprocedure('yatra_registration_counts()') is not null
-- 2026-12-26-profile-phone-and-id-proof.sql
union all select 'devotee_id_proofs.aadhaar_number', exists (
  select 1 from information_schema.columns where table_name = 'devotee_id_proofs' and column_name = 'aadhaar_number')
union all select 'devotee_id_proofs.photo_path removed', not exists (
  select 1 from information_schema.columns where table_name = 'devotee_id_proofs' and column_name = 'photo_path')
union all select 'family_links.aadhaar_number', exists (
  select 1 from information_schema.columns where table_name = 'family_links' and column_name = 'aadhaar_number')
union all select 'id-proofs bucket removed', not exists (
  select 1 from storage.buckets where id = 'id-proofs')
-- 2026-12-27-deity-darshan-archive.sql (Google Drive photo storage only)
union all select 'darshan_albums table', to_regclass('public.darshan_albums') is not null
union all select 'darshan_daily_links table', to_regclass('public.darshan_daily_links') is not null
union all select 'darshan_likes table', to_regclass('public.darshan_likes') is not null
union all select 'darshan_like_counts()', to_regprocedure('darshan_like_counts(text[])') is not null
-- 2026-12-28-notices-auto-cleanup.sql
union all select 'cleanup_old_notifications()', to_regprocedure('cleanup_old_notifications()') is not null
union all select 'notifications_auto_cleanup trigger', exists (
  select 1 from pg_trigger where tgname = 'notifications_auto_cleanup')
-- 2026-12-29-daily-seva-auto-cleanup.sql
union all select 'cleanup_past_daily_sevas()', to_regprocedure('cleanup_past_daily_sevas()') is not null
union all select 'daily_sevas_auto_cleanup trigger', exists (
  select 1 from pg_trigger where tgname = 'daily_sevas_auto_cleanup');
