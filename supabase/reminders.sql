-- Automated seva-deadline reminders — 24h / 12h / 5h / 1h before a
-- service's deadline, personal to each confirmed, non-completed volunteer.
--
-- This is NOT applied by schema.sql — it needs the pg_cron extension,
-- which is a per-project opt-in (Supabase Dashboard → Database →
-- Extensions → enable "pg_cron"). Run this whole file in the SQL Editor
-- once pg_cron is enabled.

create or replace function send_due_service_reminders()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  hours_before numeric;
begin
  for r in
    select
      sv.id as volunteer_id,
      sv.devotee_id,
      sv.service_id,
      sv.reminder_24h_sent,
      sv.reminder_12h_sent,
      sv.reminder_5h_sent,
      sv.reminder_1h_sent,
      s.title,
      s.deadline
    from service_volunteers sv
    join services s on s.id = sv.service_id
    where sv.status = 'confirmed'
      and sv.completed_at is null
      and s.deadline is not null
      and s.deadline > now()
  loop
    hours_before := extract(epoch from (r.deadline - now())) / 3600.0;

    if hours_before <= 1 and not r.reminder_1h_sent then
      insert into notifications (type, message, service_id, recipient_devotee_id, sent_by)
      values ('reminder', r.title || ' is due in about 1 hour.', r.service_id, r.devotee_id, null);
      update service_volunteers set reminder_1h_sent = true where id = r.volunteer_id;

    elsif hours_before <= 5 and not r.reminder_5h_sent then
      insert into notifications (type, message, service_id, recipient_devotee_id, sent_by)
      values ('reminder', r.title || ' is due in about 5 hours.', r.service_id, r.devotee_id, null);
      update service_volunteers set reminder_5h_sent = true where id = r.volunteer_id;

    elsif hours_before <= 12 and not r.reminder_12h_sent then
      insert into notifications (type, message, service_id, recipient_devotee_id, sent_by)
      values ('reminder', r.title || ' is due in about 12 hours.', r.service_id, r.devotee_id, null);
      update service_volunteers set reminder_12h_sent = true where id = r.volunteer_id;

    elsif hours_before <= 24 and not r.reminder_24h_sent then
      insert into notifications (type, message, service_id, recipient_devotee_id, sent_by)
      values ('reminder', r.title || ' is due in about 24 hours.', r.service_id, r.devotee_id, null);
      update service_volunteers set reminder_24h_sent = true where id = r.volunteer_id;
    end if;
  end loop;
end;
$$;

-- Runs every 15 minutes. Adjust the schedule if you want tighter/looser
-- timing on the reminder windows (they're all "about" that many hours out,
-- not exact, precisely because the job runs on an interval).
select cron.schedule(
  'send-due-service-reminders',
  '*/15 * * * *',
  $$select send_due_service_reminders()$$
);

-- To stop/replace the schedule later:
--   select cron.unschedule('send-due-service-reminders');

-- Daily cleanup of notices older than 1 month (runs at 22:00 UTC / 03:30 IST).
-- Requires `cleanup_old_notifications()` from 2026-12-28-notices-auto-cleanup.sql.
select cron.schedule(
  'cleanup-old-notifications',
  '0 22 * * *',
  $$select public.cleanup_old_notifications()$$
);

-- Daily cleanup of backdated Daily Seva slots & bookings (runs at 18:35 UTC / 00:05 IST).
-- Requires `cleanup_past_daily_sevas()` from 2026-12-29-daily-seva-auto-cleanup.sql.
select cron.schedule(
  'cleanup-past-daily-sevas',
  '35 18 * * *',
  $$select public.cleanup_past_daily_sevas()$$
);
