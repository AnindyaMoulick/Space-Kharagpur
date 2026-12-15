-- Seva report and form responses.
--
-- Seva selections are already stored, one row per devotee per seva:
--   service_volunteers   (Seva; unique service_id + devotee_id)
--   daily_seva_bookings  (Daily Seva; unique seva_id + devotee_id)
-- and form submissions in registrations / feedback_responses. This adds the
-- two things the admin report needs on top of them:
--
-- 1. service_volunteers.confirmed_at: when the devotee became confirmed.
--    Same as created_at for sevas that confirm at once, but later for ones
--    an admin approves from the waiting list. Set by trigger, cleared if the
--    row leaves 'confirmed'.
-- 2. registrations.devotee_id / feedback_responses.devotee_id: the signed-in
--    devotee who submitted, when there is one. Forms also take submissions
--    from people who aren't signed in (shared links), so it stays nullable.

-- 1 -------------------------------------------------------------------------
alter table service_volunteers add column if not exists confirmed_at timestamptz;

update service_volunteers
set confirmed_at = created_at
where status = 'confirmed' and confirmed_at is null;

create or replace function service_volunteers_set_confirmed_at()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'confirmed' then
    if tg_op = 'INSERT' or old.status is distinct from 'confirmed' then
      new.confirmed_at := coalesce(new.confirmed_at, now());
    end if;
  else
    new.confirmed_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists service_volunteers_confirmed_at on service_volunteers;
create trigger service_volunteers_confirmed_at
  before insert or update of status on service_volunteers
  for each row execute function service_volunteers_set_confirmed_at();

create index if not exists service_volunteers_confirmed_idx
  on service_volunteers (service_id, confirmed_at) where status = 'confirmed';

-- 2 -------------------------------------------------------------------------
alter table registrations add column if not exists devotee_id uuid references devotees(id) on delete set null;
alter table feedback_responses add column if not exists devotee_id uuid references devotees(id) on delete set null;

-- A trigger rather than a column default: submit_form() runs as security
-- definer, but auth.uid() still reads the caller's token, and the existence
-- check keeps a signed-in account without a devotee row from failing the
-- foreign key (and so the submission).
create or replace function set_submitting_devotee()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.devotee_id is null and auth.uid() is not null
     and exists (select 1 from devotees where id = auth.uid()) then
    new.devotee_id := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists registrations_devotee on registrations;
create trigger registrations_devotee
  before insert on registrations
  for each row execute function set_submitting_devotee();

drop trigger if exists feedback_responses_devotee on feedback_responses;
create trigger feedback_responses_devotee
  before insert on feedback_responses
  for each row execute function set_submitting_devotee();

-- Live updates for feedback responses too (registrations already have it),
-- so the admin's response count and list refresh on their own.
drop trigger if exists feedback_responses_live on feedback_responses;
create trigger feedback_responses_live
  after insert or update or delete on feedback_responses
  for each statement execute function broadcast_live_change();

notify pgrst, 'reload schema';
