-- Run after the pending migrations. Every row should say true.
-- (The Dashboard editor has cut long scripts short at a $$ block before,
-- so check rather than trusting a green "Success".)

select 'darshans.drive_file_id' as object, exists (
  select 1 from information_schema.columns where table_name = 'darshans' and column_name = 'drive_file_id') as ok
union all select 'drive_folders table', to_regclass('public.drive_folders') is not null
union all select 'classes.description', exists (
  select 1 from information_schema.columns where table_name = 'classes' and column_name = 'description')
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
  select 1 from pg_policies where tablename = 'events' and policyname = 'events_not_removed');
