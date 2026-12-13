-- ===========================================================================
-- Home screen: Program Information (admin-managed, no images)
-- ===========================================================================
--
-- programs  the temple's regular programs, shown under "Program Information"
--           on home. Each one either repeats every week on a weekday
--           (weekday 0 = Sunday … 6 = Saturday) or happens once on a date.
--           Exactly one of the two is set.
--
-- Everyone signed in can read. Only admins (is_admin()) can insert, update
-- or delete — enforced here, not only by hiding buttons in the app.
--
-- Safe to run more than once. Needs touch_updated_at() from
-- 2026-12-14-home-announcements-and-events.sql (re-created here anyway).

create table if not exists programs (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  weekday smallint check (weekday between 0 and 6),
  program_date date,
  -- Wall-clock IST "HH:MM".
  start_time text not null check (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_time text check (end_time is null or end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  venue text check (venue is null or char_length(venue) <= 120),
  details text check (details is null or char_length(details) <= 500),
  created_by uuid references devotees(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint programs_weekly_or_dated check ((weekday is null) <> (program_date is null))
);

create index if not exists programs_weekday_idx on programs (weekday);
create index if not exists programs_program_date_idx on programs (program_date);

create or replace function touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists programs_touch_updated_at on programs;
create trigger programs_touch_updated_at
  before update on programs
  for each row execute function touch_updated_at();

alter table programs enable row level security;

drop policy if exists programs_select on programs;
create policy programs_select on programs
  for select using (is_admin() or auth.uid() is not null);
drop policy if exists programs_insert on programs;
create policy programs_insert on programs
  for insert with check (is_admin());
drop policy if exists programs_update on programs;
create policy programs_update on programs
  for update using (is_admin()) with check (is_admin());
drop policy if exists programs_delete on programs;
create policy programs_delete on programs
  for delete using (is_admin());

-- Removed devotees are shut out of every table (2026-12-12-devotee-permissions.sql).
drop policy if exists programs_not_removed on programs;
create policy programs_not_removed on programs
  as restrictive for all to authenticated
  using (not (select is_removed())) with check (not (select is_removed()));
