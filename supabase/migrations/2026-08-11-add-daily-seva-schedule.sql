-- Daily Seva Schedule — date-bound seva slots grouped into three fixed
-- shifts, with per-devotee bookings capped by capacity.
--
-- Deliberately a separate pair of tables from services/service_volunteers
-- rather than columns bolted onto them. The two answer different questions:
-- a `service` is an open-ended opportunity a devotee applies to (and an admin
-- may later approve), while a `daily_seva` is a slot on a specific calendar
-- day that is either free or taken the instant it's tapped. Overloading
-- services would have meant a nullable date + nullable shift + a second
-- meaning for `status` on every existing row.
--
-- Run this once in the Supabase SQL editor for the live project.

-- =========================================================================
-- Tables
-- =========================================================================

create table if not exists daily_sevas (
  id uuid primary key default gen_random_uuid(),
  -- A calendar day, not a moment — the same seva recurring tomorrow is its
  -- own row, so cancelling Tuesday never touches Wednesday.
  seva_date date not null,
  shift text not null check (shift in ('morning', 'midday', 'evening')),
  title text not null,
  category text not null check (
    category in ('altar', 'kitchen_prep', 'kitchen_cleaning', 'maintenance')
  ),
  -- The line printed under the title on the card. Usually the category's
  -- own label ("Kitchen Prep"), but sometimes a narrower one the fixed
  -- category list can't express — "Next Day Prep", "Night Closure". Null
  -- falls back to the category label in the UI.
  subcategory text,
  start_time time not null,
  end_time time not null,
  capacity integer not null check (capacity > 0),
  eligibility text not null default 'open_to_all' check (
    eligibility in ('open_to_all', 'experienced_only', 'pujari_approval')
  ),
  -- Devotees who signed up at the temple desk rather than in the app. They
  -- occupy real slots, so they count toward capacity, but they have no
  -- devotees row to hang a booking off. This is also what lets a seva be
  -- seeded as already part-full.
  offline_booked integer not null default 0 check (offline_booked >= 0),
  -- Drives the "URGENT NEED" tag. Not derived from the fill ratio on
  -- purpose: which sevas are urgent is a temple-side judgement (this one
  -- can't run short-staffed) that no threshold on slots reproduces.
  is_urgent boolean not null default false,
  created_by uuid references devotees (id) on delete set null,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);

create table if not exists daily_seva_bookings (
  id uuid primary key default gen_random_uuid(),
  seva_id uuid not null references daily_sevas (id) on delete cascade,
  devotee_id uuid not null references devotees (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- One devotee, one slot. The insert path relies on this to close the
  -- double-tap race rather than checking first.
  unique (seva_id, devotee_id)
);

create index if not exists daily_sevas_date_idx on daily_sevas (seva_date);
create index if not exists daily_seva_bookings_seva_idx on daily_seva_bookings (seva_id);
create index if not exists daily_seva_bookings_devotee_idx on daily_seva_bookings (devotee_id);

-- =========================================================================
-- RLS
-- =========================================================================

alter table daily_sevas enable row level security;
alter table daily_seva_bookings enable row level security;

-- The schedule itself is public to every signed-in devotee; only admins
-- author it.
drop policy if exists daily_sevas_select on daily_sevas;
create policy daily_sevas_select on daily_sevas
  for select using (auth.uid() is not null);

drop policy if exists daily_sevas_insert on daily_sevas;
create policy daily_sevas_insert on daily_sevas
  for insert with check (is_admin());

drop policy if exists daily_sevas_update on daily_sevas;
create policy daily_sevas_update on daily_sevas
  for update using (is_admin());

-- Admin-only delete, at any time, booked or not — deleting cascades the
-- bookings away with it.
drop policy if exists daily_sevas_delete on daily_sevas;
create policy daily_sevas_delete on daily_sevas
  for delete using (is_admin());

-- A devotee sees and cancels only their own bookings. Anyone else's are
-- invisible, which is exactly why the slot counts below have to come from a
-- security definer function instead of a client-side count.
drop policy if exists daily_seva_bookings_select on daily_seva_bookings;
create policy daily_seva_bookings_select on daily_seva_bookings
  for select using (is_admin() or devotee_id = auth.uid());

drop policy if exists daily_seva_bookings_insert on daily_seva_bookings;
create policy daily_seva_bookings_insert on daily_seva_bookings
  for insert with check (is_admin() or devotee_id = auth.uid());

drop policy if exists daily_seva_bookings_update on daily_seva_bookings;
create policy daily_seva_bookings_update on daily_seva_bookings
  for update using (is_admin());

drop policy if exists daily_seva_bookings_delete on daily_seva_bookings;
create policy daily_seva_bookings_delete on daily_seva_bookings
  for delete using (is_admin() or devotee_id = auth.uid());

-- =========================================================================
-- daily_sevas_for_date() — the schedule screen's single read
-- =========================================================================
-- security definer for the same reason as service_confirmed_count(): a
-- devotee can only see their own booking rows, so counting occupied slots
-- client-side would always undercount. This exposes the count and "did I
-- book this?", never who else booked.

create or replace function daily_sevas_for_date(p_date date)
returns table (
  id uuid,
  seva_date date,
  shift text,
  title text,
  category text,
  subcategory text,
  start_time time,
  end_time time,
  capacity integer,
  eligibility text,
  is_urgent boolean,
  created_by uuid,
  created_at timestamptz,
  slots_booked integer,
  is_booked_by_me boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    s.id,
    s.seva_date,
    s.shift,
    s.title,
    s.category,
    s.subcategory,
    s.start_time,
    s.end_time,
    s.capacity,
    s.eligibility,
    s.is_urgent,
    s.created_by,
    s.created_at,
    (s.offline_booked + (
      select count(*) from daily_seva_bookings b where b.seva_id = s.id
    ))::integer,
    exists (
      select 1 from daily_seva_bookings b
      where b.seva_id = s.id and b.devotee_id = auth.uid()
    )
  from daily_sevas s
  where s.seva_date = p_date
    and auth.uid() is not null
  order by
    case s.shift when 'morning' then 1 when 'midday' then 2 else 3 end,
    s.start_time,
    s.created_at;
$$;

revoke execute on function daily_sevas_for_date(date) from public, anon;
grant execute on function daily_sevas_for_date(date) to authenticated;

-- =========================================================================
-- my_daily_seva_bookings() — the My Bookings tab
-- =========================================================================
-- Same row shape as above plus the booking's own id, so the tab can render
-- identical cards and cancel by booking id. Past days drop off on their
-- own: a booking for a day that's gone isn't a reservation any more.

create or replace function my_daily_seva_bookings()
returns table (
  id uuid,
  seva_date date,
  shift text,
  title text,
  category text,
  subcategory text,
  start_time time,
  end_time time,
  capacity integer,
  eligibility text,
  is_urgent boolean,
  created_by uuid,
  created_at timestamptz,
  slots_booked integer,
  is_booked_by_me boolean,
  booking_id uuid,
  booked_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    s.id,
    s.seva_date,
    s.shift,
    s.title,
    s.category,
    s.subcategory,
    s.start_time,
    s.end_time,
    s.capacity,
    s.eligibility,
    s.is_urgent,
    s.created_by,
    s.created_at,
    (s.offline_booked + (
      select count(*) from daily_seva_bookings b2 where b2.seva_id = s.id
    ))::integer,
    true,
    b.id,
    b.created_at
  from daily_seva_bookings b
  join daily_sevas s on s.id = b.seva_id
  where b.devotee_id = auth.uid()
    and auth.uid() is not null
    and s.seva_date >= current_date
  order by s.seva_date, s.start_time;
$$;

revoke execute on function my_daily_seva_bookings() from public, anon;
grant execute on function my_daily_seva_bookings() to authenticated;

-- =========================================================================
-- book_daily_seva() — the one write path for a booking
-- =========================================================================
-- Locking the seva row for the duration serializes concurrent books for the
-- same slot, so the count-then-insert can't overshoot capacity when two
-- devotees tap at once. Unlike services.capacity (a soft cap that spills
-- into a pending queue), this one is hard: a daily slot either has room or
-- it doesn't.

create or replace function book_daily_seva(p_seva_id uuid)
returns daily_seva_bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_capacity integer;
  v_offline integer;
  v_date date;
  v_booked integer;
  result daily_seva_bookings;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to book a seva.';
  end if;

  select capacity, offline_booked, seva_date
    into v_capacity, v_offline, v_date
  from daily_sevas
  where id = p_seva_id
  for update;

  if v_capacity is null then
    raise exception 'Seva not found';
  end if;

  if v_date < current_date then
    raise exception 'That seva has already passed.';
  end if;

  select v_offline + count(*) into v_booked
  from daily_seva_bookings
  where seva_id = p_seva_id;

  if v_booked >= v_capacity then
    raise exception 'This seva is already fully booked.';
  end if;

  insert into daily_seva_bookings (seva_id, devotee_id)
  values (p_seva_id, auth.uid())
  returning * into result;

  return result;
exception
  when unique_violation then
    raise exception 'You have already booked this seva.';
end;
$$;

revoke execute on function book_daily_seva(uuid) from public, anon;
grant execute on function book_daily_seva(uuid) to authenticated;

-- =========================================================================
-- Seed — today's schedule
-- =========================================================================
-- The six slots the schedule was designed around. offline_booked carries
-- the already-taken counts (3/3, 5/10, 2/5, 4/6, 6/12, 1/4) so a fresh
-- database renders a realistic day rather than six empty cards. Guarded so
-- re-running the migration doesn't duplicate them.

insert into daily_sevas (
  seva_date, shift, title, category, subcategory,
  start_time, end_time, capacity, eligibility, offline_booked, is_urgent
)
select * from (
  values
    (current_date, 'morning', 'Deity Dressing', 'altar', 'Altar',
     time '05:00', time '08:00', 3, 'experienced_only', 3, false),
    (current_date, 'morning', 'Sabji Cutting', 'kitchen_prep', 'Kitchen Prep',
     time '05:00', time '08:00', 10, 'open_to_all', 5, true),
    (current_date, 'midday', 'Deity Plate Washing', 'kitchen_cleaning', 'Kitchen Cleaning',
     time '11:00', time '14:00', 5, 'open_to_all', 2, false),
    (current_date, 'midday', 'Cooking Assistance', 'kitchen_prep', 'Kitchen Prep',
     time '11:00', time '14:00', 6, 'pujari_approval', 4, false),
    (current_date, 'evening', 'Sabji Cutting', 'kitchen_prep', 'Next Day Prep',
     time '17:30', time '20:30', 12, 'open_to_all', 6, false),
    (current_date, 'evening', 'Deity Plate Washing', 'kitchen_cleaning', 'Night Closure',
     time '17:30', time '20:30', 4, 'open_to_all', 1, false)
) as seed (
  seva_date, shift, title, category, subcategory,
  start_time, end_time, capacity, eligibility, offline_booked, is_urgent
)
where not exists (select 1 from daily_sevas where seva_date = current_date);
