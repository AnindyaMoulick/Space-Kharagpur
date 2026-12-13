-- ===========================================================================
-- Vaishnava calendar ("Events" on the home screen)
-- ===========================================================================
--
-- One row per calendar entry for Kharagpur (IST), imported from ISKCON's
-- GCal with scripts/vaishnava-calendar/import-gcal.mjs. That script writes
-- supabase/data/vaishnava-calendar-<year>.sql, which replaces one year's
-- rows; run it in the SQL editor after this migration.
--
-- The app also ships a bundled copy of the same data
-- (apps/mobile/src/data/vaishnava-calendar/kharagpur.json) and falls back to
-- it offline or for a year this table doesn't have yet.
--
-- Safe to run more than once.

create table if not exists vaishnava_events (
  -- "<date>-<slug of title>", made by the import script. Stable across
  -- re-imports, so a re-run replaces rows instead of duplicating them.
  id text primary key,
  date date not null,
  title text not null check (length(btrim(title)) > 0 and title = btrim(title)),
  category text not null
    check (category in ('festival', 'appearance', 'disappearance', 'ekadasi', 'breakfast', 'other')),
  -- Break-fast window as wall-clock IST "HH:MM". Text, not time/timestamptz,
  -- so nothing on the way converts it to another time zone.
  parana_start text check (parana_start is null or parana_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  parana_end text check (parana_end is null or parana_end ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  -- Shared by the "… begins" and "… ends" rows of a month-long period.
  period_id text,
  -- Order within a day; lowest first (the one shown on the collapsed card).
  sort_order integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (date, title)
);

create index if not exists vaishnava_events_date_idx on vaishnava_events (date);

alter table vaishnava_events enable row level security;

drop policy if exists vaishnava_events_select on vaishnava_events;
create policy vaishnava_events_select on vaishnava_events
  for select using (is_admin() or auth.uid() is not null);

drop policy if exists vaishnava_events_insert on vaishnava_events;
create policy vaishnava_events_insert on vaishnava_events
  for insert with check (is_admin());

drop policy if exists vaishnava_events_update on vaishnava_events;
create policy vaishnava_events_update on vaishnava_events
  for update using (is_admin());

drop policy if exists vaishnava_events_delete on vaishnava_events;
create policy vaishnava_events_delete on vaishnava_events
  for delete using (is_admin());

-- Removed devotees are shut out of every table (see
-- 2026-12-12-devotee-permissions.sql); that loop only covered the tables
-- that existed then.
drop policy if exists vaishnava_events_not_removed on vaishnava_events;
create policy vaishnava_events_not_removed on vaishnava_events
  as restrictive for all to authenticated
  using (not (select is_removed()))
  with check (not (select is_removed()));
