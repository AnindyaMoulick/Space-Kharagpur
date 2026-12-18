-- ===========================================================================
-- Notices: automatic 1-month retention cleanup
-- ===========================================================================
--
-- Automatically deletes notices (rows in `notifications`) older than 1 month
-- to free up Supabase database space. Because `notification_comments` has
-- `on delete cascade`, all comments and replies on deleted notices are
-- automatically removed at the same time.
--
-- Future-scheduled notices (`send_at > now()`) are never deleted early: a
-- notice is eligible for deletion only once BOTH `created_at` and its
-- effective date `coalesce(send_at, created_at)` are older than 1 month.
--
-- Runs automatically via three complementary layers:
--   1. Immediately once when this migration is executed.
--   2. On every new notice insert (statement trigger — needs no extensions).
--   3. Daily via `pg_cron` (when the `pg_cron` extension is enabled), plus
--      throttled RPC calls from the app when loading Notices.
--
-- Safe to run more than once.

create index if not exists notifications_created_at_idx
  on notifications (created_at);

create or replace function cleanup_old_notifications()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted_count integer;
begin
  delete from notifications
  where created_at < now() - interval '1 month'
    and coalesce(send_at, created_at) < now() - interval '1 month';

  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

grant execute on function cleanup_old_notifications() to authenticated;

create or replace function trigger_cleanup_old_notifications()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.cleanup_old_notifications();
  return null;
end;
$$;

drop trigger if exists notifications_auto_cleanup on notifications;
create trigger notifications_auto_cleanup
  after insert on notifications
  for each statement execute function trigger_cleanup_old_notifications();

-- Run one immediate cleanup right now.
select cleanup_old_notifications();

-- If pg_cron is enabled on this Supabase project, schedule a daily cleanup
-- at 22:00 UTC (03:30 AM IST) so expired notices are removed even during
-- quiet periods with no app opens or new inserts.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid)
    from cron.job
    where jobname = 'cleanup-old-notifications';

    perform cron.schedule(
      'cleanup-old-notifications',
      '0 22 * * *',
      'select public.cleanup_old_notifications();'
    );
  end if;
end $$;

notify pgrst, 'reload schema';
