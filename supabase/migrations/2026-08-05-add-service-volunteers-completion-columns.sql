-- Same schema-drift sweep as the sibling 2026-08-05 migrations, this time
-- for the "deadline/completion tracking" feature batch named in
-- docs/follow-up.md as one of the pieces applied piecemeal via chat and
-- possibly missed. Found while checking why "Create seva" (which touches
-- the sibling services.deadline column) wasn't working — the live
-- service_volunteers table has none of its 5 completion/reminder columns.
--
-- Confirmed via anon-key REST probe (2026-08-05): completed_at,
-- reminder_24h_sent, reminder_12h_sent, reminder_5h_sent, and
-- reminder_1h_sent all 42703 "column does not exist". Without these, the
-- "Mark as completed" action and the pg_cron reminder job
-- (supabase/reminders.sql) cannot possibly be working on the live project
-- yet either — both depend on this table having them.
--
-- Run this once in the Supabase SQL editor for the live project, alongside
-- 2026-08-05-add-services-deadline-column.sql.

alter table service_volunteers
  add column if not exists completed_at timestamptz,
  add column if not exists reminder_24h_sent boolean not null default false,
  add column if not exists reminder_12h_sent boolean not null default false,
  add column if not exists reminder_5h_sent boolean not null default false,
  add column if not exists reminder_1h_sent boolean not null default false;

create index if not exists service_volunteers_reminder_lookup_idx
  on service_volunteers (service_id)
  where completed_at is null and status = 'confirmed';

-- service_volunteers_update is admin-only (a devotee self-updating their
-- own row could otherwise flip their own `status` from pending to
-- confirmed). This function is the one narrow exception: it lets a devotee
-- set completed_at on their own row only, nothing else, stopping further
-- deadline reminders for that assignment.
create or replace function mark_service_volunteer_completed(volunteer_id uuid)
returns service_volunteers
language plpgsql
security definer
set search_path = public
as $$
declare
  result service_volunteers;
begin
  update service_volunteers
  set completed_at = now()
  where id = volunteer_id
    and devotee_id = auth.uid()
  returning * into result;

  if result.id is null then
    raise exception 'Not found, or not your own assignment';
  end if;

  return result;
end;
$$;

grant execute on function mark_service_volunteer_completed(uuid) to authenticated;
