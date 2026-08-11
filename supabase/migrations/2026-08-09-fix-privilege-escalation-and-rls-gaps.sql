-- Bug: any signed-in devotee could promote themselves to admin, take a seva
-- spot past its capacity (or after it closed), and read every other
-- devotee's personal deadline reminders.
--
-- Root causes, in the order they are fixed below.
--
-- 1. Self-promotion via UPDATE (critical). `devotees_update` was created
--    with a USING clause and no WITH CHECK:
--
--      create policy devotees_update on devotees
--        for update using (is_admin() or id = auth.uid());
--
--    Postgres reuses USING as the check expression when WITH CHECK is
--    absent, so the *new* row was tested with the same "is this my own
--    row?" condition — which stays true when the only thing that changed is
--    `is_admin` going from false to true. `authenticated` also holds
--    table-wide UPDATE on devotees (the Supabase default grant), so the
--    `is_admin` column was writable too. Confirmed against the live project
--    inside a DO block that always raises (so the write rolled back): a
--    plain `update devotees set is_admin = true where id = auth.uid()`
--    executed as a non-admin devotee reported rows_updated=1 and
--    is_admin_after=t. Over PostgREST that is one PATCH
--    /rest/v1/devotees?id=eq.<own-uid> with {"is_admin": true}.
--
-- 2. Self-promotion via INSERT (critical). Same hole one step earlier:
--    `devotees_insert with check (is_admin() or id = auth.uid())` says
--    nothing about `is_admin`, and the client self-provisions its own
--    devotees row on first login (packages/api/src/queries/devotees.ts,
--    fetchOrCreateDevotee — there is no DB trigger for it, by design). A
--    brand-new sign-up could therefore create itself already admin.
--
-- 3. Seva capacity / "closed" bypass (high). apply_to_service() enforces
--    both rules, but it was never the only way in:
--    `service_volunteers_insert with check (is_admin() or devotee_id =
--    auth.uid())` combined with the status CHECK constraint allowing
--    'confirmed' let a devotee POST the row directly and hand themselves a
--    confirmed spot on a full or closed seva.
--
-- 4. Personal reminders readable by everyone (live-only drift). schema.sql
--    scopes notification reads to the recipient, but the live project still
--    had `notifications_select` as `qual: (auth.uid() IS NOT NULL)` — the
--    recipient scoping was written in the repo and never applied. Verified
--    against pg_policies on the live project. The drift runs deeper than
--    the policy: the live `notifications` table has no
--    `recipient_devotee_id` column at all and none of supabase/
--    reminders.sql's functions exist there, so the automated per-volunteer
--    reminder feature is repo-only for now. That section is therefore
--    guarded — it fixes the policy on any project that does have the
--    column, and no-ops (with a notice) on one that does not.
--
-- Admin standing is preserved throughout: every policy below is still
-- "is_admin() OR <normal condition>". Because the `is_admin` column grant
-- is withdrawn from clients entirely, admins change admin standing through
-- the new set_devotee_admin() function rather than a direct write.
--
-- Run this once in the Supabase SQL editor for the live project.

-- =========================================================================
-- 1 + 2. devotees: `is_admin` is not self-writable
-- =========================================================================
-- The WITH CHECK is what actually closes the hole: a non-admin may write
-- their own row only while leaving `is_admin` false (which is what it
-- already is for them — a non-admin cannot be demoting anything). Admins
-- keep the unconditional first branch.

alter policy devotees_update on devotees
  using (is_admin() or id = auth.uid())
  with check (
    is_admin()
    or (id = auth.uid() and is_admin = false)
  );

alter policy devotees_insert on devotees
  with check (
    is_admin()
    or (id = auth.uid() and is_admin = false)
  );

-- Second layer, independent of RLS: withdraw the column privilege so the
-- `is_admin` column is not writable by a client at all, no matter how a
-- future policy edit goes. Postgres cannot subtract a single column from a
-- table-wide grant, so the table-wide INSERT/UPDATE is revoked and
-- re-granted column by column. The column list is read from the catalog at
-- apply time rather than hard-coded, because the live project has columns
-- that supabase/schema.sql does not (see docs/follow-up.md) and a
-- hard-coded list would silently drop write access to them.
--
-- MAINTENANCE: a column added to devotees after this migration runs is NOT
-- covered by these grants and will be read-only for clients until it is
-- granted. Add `grant insert (new_col), update (new_col) on devotees to
-- authenticated;` to the migration that adds it.
--
-- anon is revoked outright: an unauthenticated caller has no business
-- writing the devotee directory, and RLS already rejected it (auth.uid() is
-- null), so nothing is lost.

do $$
declare
  v_columns text;
begin
  select string_agg(quote_ident(attname), ', ' order by attnum)
  into v_columns
  from pg_attribute
  where attrelid = 'public.devotees'::regclass
    and attnum > 0
    and not attisdropped
    and attname <> 'is_admin';

  revoke insert, update on public.devotees from anon, authenticated;
  execute format(
    'grant insert (%s), update (%s) on public.devotees to authenticated',
    v_columns,
    v_columns
  );
end $$;

-- =========================================================================
-- set_devotee_admin() helper
-- =========================================================================
-- With the column grant withdrawn, this is now the only way to change admin
-- standing from a client — the admin equivalent of what
-- mark_service_volunteer_completed() does for a devotee's own row. Security
-- definer for the write, with an explicit is_admin() gate as the authority
-- check (the function bypasses RLS, so the gate is the whole protection).
-- Refuses to demote the last remaining admin, which would lock every
-- admin-only screen and this very function out of the project.

create or replace function set_devotee_admin(p_devotee_id uuid, p_is_admin boolean)
returns devotees
language plpgsql
security definer
set search_path = public
as $$
declare
  result devotees;
  v_remaining_admins integer;
begin
  if not is_admin() then
    raise exception 'Only an admin can change admin standing.';
  end if;

  if p_is_admin = false then
    select count(*) into v_remaining_admins
    from devotees
    where is_admin and id <> p_devotee_id;

    if v_remaining_admins = 0 then
      raise exception 'Cannot remove the last remaining admin.';
    end if;
  end if;

  update devotees
  set is_admin = p_is_admin
  where id = p_devotee_id
  returning * into result;

  if result.id is null then
    raise exception 'Devotee not found';
  end if;

  return result;
end;
$$;

revoke execute on function set_devotee_admin(uuid, boolean) from public, anon;
grant execute on function set_devotee_admin(uuid, boolean) to authenticated;

-- =========================================================================
-- 3. service_volunteers: a self-inserted row can only ever be pending
-- =========================================================================
-- apply_to_service() stays the sanctioned path (it is security definer, so
-- it is unaffected by this policy and still writes 'confirmed' when there
-- is room). Going around it now lands the devotee in the approvals queue
-- instead of on the roster: capacity and the closed-seva rule can no longer
-- be skipped by hand-writing the row, and an admin still inserts anything.

alter policy service_volunteers_insert on service_volunteers
  with check (
    is_admin()
    or (devotee_id = auth.uid() and status = 'pending')
  );

-- =========================================================================
-- 4. notifications: restore recipient scoping on the live project
-- =========================================================================
-- Identical to what supabase/schema.sql has always said; this is here
-- because the live project never received it.
--
-- Guarded on the column existing: a project that predates the personal
-- reminder work has no `recipient_devotee_id`, every notification there is
-- a broadcast, and `auth.uid() is not null` is the correct policy for it.
-- Whoever deploys reminders.sql adds the column — and this block then
-- applies the scoping on the next run. Do not drop the guard until the
-- column is live everywhere.

do $$
begin
  if exists (
    select 1
    from pg_attribute
    where attrelid = 'public.notifications'::regclass
      and attname = 'recipient_devotee_id'
      and not attisdropped
  ) then
    execute $policy$
      alter policy notifications_select on notifications
        using (
          is_admin()
          or recipient_devotee_id is null
          or recipient_devotee_id = auth.uid()
        )
    $policy$;
  else
    raise notice 'notifications.recipient_devotee_id absent — leaving notifications_select as-is (no personal reminders exist on this project yet)';
  end if;
end $$;

-- =========================================================================
-- Function grants: stop anon calling the RPCs
-- =========================================================================
-- Postgres grants EXECUTE on a new function to PUBLIC by default, so the
-- explicit `grant ... to authenticated` alongside each function never
-- narrowed anything. apply_to_service() and
-- mark_service_volunteer_completed() fail for anon anyway (auth.uid() is
-- null), but service_confirmed_count() does not — it happily told an
-- unauthenticated caller how many devotees are confirmed on any seva.

revoke execute on function service_confirmed_count(uuid) from public, anon;
revoke execute on function apply_to_service(uuid) from public, anon;
revoke execute on function mark_service_volunteer_completed(uuid) from public, anon;

grant execute on function service_confirmed_count(uuid) to authenticated;
grant execute on function apply_to_service(uuid) to authenticated;
grant execute on function mark_service_volunteer_completed(uuid) to authenticated;
