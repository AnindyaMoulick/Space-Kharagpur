-- ===========================================================================
-- Daily Seva: automatic cleanup of backdated slots & bookings
-- ===========================================================================
--
-- The Daily Seva schedule only moves forward from today (IST — Asia/Kolkata);
-- past dates are no longer visible in the app. This deletes every row in
-- `daily_sevas` whose `seva_date` is strictly before today (IST). Because
-- `daily_seva_bookings.seva_id` has `on delete cascade`, all bookings for
-- those past dates are deleted automatically at the same time, freeing up
-- Supabase database space.
--
-- Runs automatically via three complementary layers:
--   1. Immediately once when this migration is executed.
--   2. On every new `daily_sevas` insert (statement trigger — no extensions).
--   3. Daily at 00:05 AM IST (`35 18 * * *` UTC) via `pg_cron` when enabled,
--      plus throttled RPC calls from the app when loading Daily Seva.
--
-- Safe to run more than once.

create or replace function cleanup_past_daily_sevas()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted_count integer;
begin
  delete from daily_sevas
  where seva_date < (now() at time zone 'Asia/Kolkata')::date;

  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

grant execute on function cleanup_past_daily_sevas() to authenticated;

create or replace function trigger_cleanup_past_daily_sevas()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.cleanup_past_daily_sevas();
  return null;
end;
$$;

drop trigger if exists daily_sevas_auto_cleanup on daily_sevas;
create trigger daily_sevas_auto_cleanup
  after insert on daily_sevas
  for each statement execute function trigger_cleanup_past_daily_sevas();

-- Run one immediate cleanup right now.
select cleanup_past_daily_sevas();

-- If pg_cron is enabled on this Supabase project, schedule a daily cleanup
-- at 18:35 UTC (00:05 AM IST) so past dates vanish right after midnight IST.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid)
    from cron.job
    where jobname = 'cleanup-past-daily-sevas';

    perform cron.schedule(
      'cleanup-past-daily-sevas',
      '35 18 * * *',
      'select public.cleanup_past_daily_sevas();'
    );
  end if;
end $$;

notify pgrst, 'reload schema';
