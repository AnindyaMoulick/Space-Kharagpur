-- Yatra: registration, family, rooms, train tickets (replaces the AppSheet app).
--
-- Everything links to the existing devotees table: no separate users,
-- logins or profiles. The existing manage_yatras permission is the
-- "Yatra admin" role (admins hold it automatically).
--
-- Also adds two optional profile fields the Yatra lists read:
-- devotees.date_of_birth and devotees.spiritual_guide.
--
-- Safe to run more than once.

-- =========================================================================
-- 1. Profile fields
-- =========================================================================
alter table devotees add column if not exists date_of_birth date;
alter table devotees add column if not exists spiritual_guide text;
-- devotees uses column-level privileges (signed-in users write only granted
-- columns), so new profile columns need their own grants.
grant insert (date_of_birth, spiritual_guide) on devotees to authenticated;
grant update (date_of_birth, spiritual_guide) on devotees to authenticated;

-- =========================================================================
-- 2. Yatras: the details the old AppSheet app held
-- =========================================================================
alter table yatras add column if not exists place text;
alter table yatras add column if not exists start_date date;
alter table yatras add column if not exists end_date date;
alter table yatras add column if not exists fee_per_person numeric(10, 2) not null default 0;
alter table yatras add column if not exists status text not null default 'open';
alter table yatras add column if not exists notes text;
alter table yatras add column if not exists created_by uuid references devotees (id) on delete set null;
alter table yatras drop constraint if exists yatras_status_check;
alter table yatras add constraint yatras_status_check check (status in ('open', 'closed', 'completed'));

update permissions
  set description = 'Create yatras, register anyone, manage payments, rooms, train tickets and reports.'
  where key = 'manage_yatras';

-- =========================================================================
-- 3. Family links
-- =========================================================================
-- A member is either an existing devotee (member_devotee_id) or a basic
-- member with no login of their own (name, gender, date_of_birth).
create table if not exists family_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references devotees (id) on delete cascade,
  member_devotee_id uuid references devotees (id) on delete cascade,
  name text,
  gender text check (gender in ('male', 'female')),
  date_of_birth date,
  relation text,
  created_at timestamptz not null default now(),
  constraint family_links_member_check check (member_devotee_id is not null or nullif(trim(name), '') is not null),
  constraint family_links_not_self check (member_devotee_id is distinct from user_id)
);
create unique index if not exists family_links_user_member_key
  on family_links (user_id, member_devotee_id) where member_devotee_id is not null;
create index if not exists family_links_user_idx on family_links (user_id);

-- =========================================================================
-- 4. Registrations: one row per person per yatra
-- =========================================================================
create table if not exists yatra_registrations (
  id uuid primary key default gen_random_uuid(),
  yatra_id uuid not null references yatras (id) on delete cascade,
  -- Exactly one of these: an app user, or a basic family member.
  devotee_id uuid references devotees (id) on delete cascade,
  family_link_id uuid references family_links (id) on delete restrict,
  -- Whose family this person was registered with (groups the lists).
  family_head_id uuid references devotees (id) on delete set null,
  registered_by uuid references devotees (id) on delete set null,
  amount_due numeric(10, 2) not null default 0,
  amount_paid numeric(10, 2) not null default 0,
  payment_mode text check (payment_mode in ('cash', 'upi', 'other')),
  payment_status text not null default 'pending' check (payment_status in ('paid', 'partial', 'pending')),
  created_at timestamptz not null default now(),
  constraint yatra_registrations_person_check check (num_nonnulls(devotee_id, family_link_id) = 1),
  constraint yatra_registrations_amounts_check check (amount_due >= 0 and amount_paid >= 0)
);
create unique index if not exists yatra_registrations_devotee_key
  on yatra_registrations (yatra_id, devotee_id) where devotee_id is not null;
create unique index if not exists yatra_registrations_family_key
  on yatra_registrations (yatra_id, family_link_id) where family_link_id is not null;
create index if not exists yatra_registrations_yatra_idx on yatra_registrations (yatra_id);

-- =========================================================================
-- 5. Rooms and train tickets
-- =========================================================================
create table if not exists yatra_rooms (
  id uuid primary key default gen_random_uuid(),
  yatra_id uuid not null references yatras (id) on delete cascade,
  room_name text not null,
  place text,
  capacity integer not null default 1 check (capacity > 0),
  type text not null default 'family' check (type in ('male', 'female', 'family')),
  created_at timestamptz not null default now()
);
create index if not exists yatra_rooms_yatra_idx on yatra_rooms (yatra_id);

-- One room per registration (a registration belongs to one yatra).
create table if not exists room_assignments (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references yatra_rooms (id) on delete cascade,
  registration_id uuid not null unique references yatra_registrations (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists room_assignments_room_idx on room_assignments (room_id);

create table if not exists train_tickets (
  id uuid primary key default gen_random_uuid(),
  yatra_id uuid not null references yatras (id) on delete cascade,
  journey text not null default 'Onward',
  train_name text,
  train_number text,
  travel_date date,
  pnr text,
  booked_by text,
  created_at timestamptz not null default now()
);
create index if not exists train_tickets_yatra_idx on train_tickets (yatra_id);

create table if not exists ticket_passengers (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references train_tickets (id) on delete cascade,
  registration_id uuid not null references yatra_registrations (id) on delete cascade,
  coach text,
  seat text,
  created_at timestamptz not null default now(),
  unique (ticket_id, registration_id)
);
create index if not exists ticket_passengers_registration_idx on ticket_passengers (registration_id);

-- =========================================================================
-- 6. Helpers and triggers
-- =========================================================================

-- Can the caller see this registration? Yatra admins see all; a devotee
-- sees their own and the family members they registered.
create or replace function yatra_registration_visible(reg uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select has_permission('manage_yatras') or exists (
    select 1 from yatra_registrations r
    where r.id = reg
      and (r.devotee_id = auth.uid() or r.family_head_id = auth.uid() or r.registered_by = auth.uid())
  );
$$;
grant execute on function yatra_registration_visible(uuid) to authenticated;

-- Registered count per yatra for the list cards. Totals only, so devotees
-- see how many are going without seeing who.
create or replace function yatra_registration_counts()
returns table (yatra_id uuid, registered bigint)
language sql
security definer
stable
set search_path = public
as $$
  select r.yatra_id, count(*) from yatra_registrations r
  where auth.uid() is not null and not is_removed()
  group by r.yatra_id;
$$;
grant execute on function yatra_registration_counts() to authenticated;

-- Payment fields: only Yatra admins set them. A devotee's own registration
-- always starts at the yatra fee, nothing paid. Status follows the amounts.
create or replace function yatra_registrations_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  is_manager boolean := has_permission('manage_yatras') or auth.uid() is null;
begin
  if tg_op = 'INSERT' and not is_manager then
    select coalesce(y.fee_per_person, 0) into new.amount_due from yatras y where y.id = new.yatra_id;
    new.amount_paid := 0;
    new.payment_mode := null;
    new.registered_by := auth.uid();
  end if;
  if tg_op = 'UPDATE' and not is_manager then
    raise exception 'Only yatra admins can change a registration';
  end if;
  new.payment_status := case
    when new.amount_paid >= new.amount_due then 'paid'
    when new.amount_paid > 0 then 'partial'
    else 'pending'
  end;
  return new;
end;
$$;

drop trigger if exists yatra_registrations_guard on yatra_registrations;
create trigger yatra_registrations_guard
  before insert or update on yatra_registrations
  for each row execute function yatra_registrations_guard();

-- =========================================================================
-- 7. Row level security
-- =========================================================================