-- Live Contact Admin chat: stream new admin_messages rows to the app over
-- Supabase Realtime (useThreadRealtime in packages/api). Realtime applies
-- the table's RLS, so a devotee only receives their own thread and admins
-- receive every thread. Safe to run more than once.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'admin_messages'
  ) then
    alter publication supabase_realtime add table admin_messages;
  end if;
end $$;
