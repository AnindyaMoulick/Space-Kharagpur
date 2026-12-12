-- ===========================================================================
-- Theme of the App + protect devotee privilege columns
-- ===========================================================================

-- 1. The devotee's chosen app theme, so it follows them to another device.
--    Free text on purpose: the list of themes lives in the app
--    (apps/mobile/src/theme/themes.ts) and an unknown id falls back to the
--    default there, so adding a theme never needs a migration.
alter table devotees add column if not exists theme text;

-- 2. devotees_update lets a devotee edit their own row, which until now
--    included is_admin and role: anyone signed in could make themselves an
--    admin or a scanner through the API. This trigger keeps those two
--    columns admin-only while leaving name, avatar, theme, etc. editable.
create or replace function devotees_guard_privileges()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.is_admin is distinct from old.is_admin or new.role is distinct from old.role)
     and not is_admin()
     -- Lets the SQL editor / service role (no signed-in user) still change them.
     and auth.uid() is not null then
    raise exception 'Only admins can change admin or staff roles';
  end if;
  return new;
end;
$$;

drop trigger if exists devotees_guard_privileges on devotees;
create trigger devotees_guard_privileges
  before update on devotees
  for each row execute function devotees_guard_privileges();

-- Same rule for new rows: a devotee creating their own row can't start as
-- an admin or with a staff role.
create or replace function devotees_guard_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.is_admin or new.role is not null) and not is_admin() and auth.uid() is not null then
    raise exception 'Only admins can grant admin or staff roles';
  end if;
  return new;
end;
$$;

drop trigger if exists devotees_guard_insert on devotees;
create trigger devotees_guard_insert
  before insert on devotees
  for each row execute function devotees_guard_insert();
