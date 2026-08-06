-- Bug: applying to a seva at capacity always landed as "confirmed" instead
-- of "pending", for every non-admin devotee, no matter how full the seva
-- already was.
--
-- Root cause: the capacity check in useApplyToService() (packages/api/src/
-- queries/serviceVolunteers.ts) ran as a plain client-side count query:
--
--   select count(*) from service_volunteers
--   where service_id = :id and status = 'confirmed'
--
-- ...executed with the *applying devotee's* own session. The
-- service_volunteers_select RLS policy is `is_admin() or devotee_id =
-- auth.uid()` — a non-admin devotee can only ever see their own rows. So
-- that count query always returned 0 for anyone who hadn't already applied
-- (i.e. every first-time applicant), regardless of how many *other*
-- devotees were already confirmed. The capacity check never actually saw
-- capacity being reached, so every applicant landed as "confirmed".
--
-- Fix: move the count-then-insert into a SECURITY DEFINER function (same
-- pattern as mark_service_volunteer_completed below it), so the capacity
-- count runs with elevated privilege and actually sees every confirmed row
-- for the service, not just the caller's own. As a bonus this also locks
-- the services row for the duration of the check+insert, which closes the
-- count-then-insert race at the capacity boundary that docs/follow-up.md
-- flagged as an accepted gap.
--
-- Run this once in the Supabase SQL editor for the live project.

create or replace function apply_to_service(p_service_id uuid)
returns service_volunteers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type text;
  v_capacity integer;
  v_confirmed_count integer;
  v_status text := 'confirmed';
  result service_volunteers;
begin
  -- Lock the service row so concurrent applies for the same seva serialize
  -- instead of racing each other at the capacity boundary.
  select type, capacity into v_type, v_capacity
  from services
  where id = p_service_id
  for update;

  if v_type is null then
    raise exception 'Service not found';
  end if;

  if v_type = 'closed' then
    raise exception 'This service is closed and no longer accepting volunteers.';
  end if;

  if v_capacity is not null then
    select count(*) into v_confirmed_count
    from service_volunteers
    where service_id = p_service_id
      and status = 'confirmed';

    if v_confirmed_count >= v_capacity then
      v_status := 'pending';
    end if;
  end if;

  insert into service_volunteers (service_id, devotee_id, status)
  values (p_service_id, auth.uid(), v_status)
  returning * into result;

  return result;
exception
  when unique_violation then
    raise exception 'You have already applied to this service.';
end;
$$;

grant execute on function apply_to_service(uuid) to authenticated;

-- Same RLS-visibility gap, second symptom: the seva detail screen has no
-- way to tell a devotee upfront "this is already full, you'd be requesting
-- a spot" before they tap Apply — it can see services.capacity but not the
-- confirmed count (same reason apply_to_service had to move server-side).
-- Exposes only a count, never who's confirmed, so it's safe for any
-- authenticated devotee to call regardless of their own enrollment.
create or replace function service_confirmed_count(p_service_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer
  from service_volunteers
  where service_id = p_service_id
    and status = 'confirmed';
$$;

grant execute on function service_confirmed_count(uuid) to authenticated;
