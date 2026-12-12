-- ===========================================================================
-- Devotee access: admin and permission changes as database functions
-- ===========================================================================
--
-- Follows 2026-12-12-devotee-permissions.sql. The Manage Devotee screen
-- used to write devotees.is_admin and devotee_permissions directly, which
-- depends on every RLS policy and trigger on those tables lining up in the
-- live database. These functions do the admin check themselves and run as
-- the owner, so "make admin" and permission toggles work the same way
-- remove_devotee() and reset_devotee_access() already do.
--
-- Safe to run more than once.

-- The live database already had a set_devotee_admin(uuid, boolean) with a
-- different return type (not from this repo), which "create or replace"
-- can't change. Drop both first; nothing else depends on them.
drop function if exists set_devotee_admin(uuid, boolean);
drop function if exists set_devotee_permission(uuid, text, boolean);

create or replace function set_devotee_admin(target uuid, make_admin boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'Only admins can change admin access' using errcode = '42501';
  end if;
  if target = auth.uid() and not make_admin then
    raise exception 'You can''t remove your own admin access';
  end if;
  if not exists (select 1 from devotees where id = target and removed_at is null) then
    raise exception 'That devotee doesn''t exist or has been removed';
  end if;
  update devotees set is_admin = make_admin where id = target;
end;
$$;
grant execute on function set_devotee_admin(uuid, boolean) to authenticated;

create or replace function set_devotee_permission(target uuid, perm text, grant_it boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'Only admins can change permissions' using errcode = '42501';
  end if;
  if not exists (select 1 from permissions where key = perm) then
    raise exception 'Unknown permission %', perm;
  end if;
  if grant_it then
    if not exists (select 1 from devotees where id = target and removed_at is null) then
      raise exception 'That devotee doesn''t exist or has been removed';
    end if;
    insert into devotee_permissions (devotee_id, permission, granted_by)
    values (target, perm, auth.uid())
    on conflict (devotee_id, permission) do nothing;
  else
    delete from devotee_permissions where devotee_id = target and permission = perm;
  end if;
end;
$$;
grant execute on function set_devotee_permission(uuid, text, boolean) to authenticated;
