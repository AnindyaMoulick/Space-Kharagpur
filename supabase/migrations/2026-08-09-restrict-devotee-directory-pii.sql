-- Bug: every signed-in devotee could read every other devotee's email
-- address, mobile number and age straight off the API.
--
-- Root cause: `devotees_select` is `is_admin() or auth.uid() is not null` —
-- row-level, and RLS has no column dimension, so "can see the row" meant
-- "can see all of it". The devotee directory screen
-- (apps/mobile/src/app/(drawer)/devotees.tsx) renders those fields only
-- when `isAdmin`, but that is a render-time `if` in the client: the data
-- was already on the wire. Confirmed by reading the policy and the screen
-- together — one `GET /rest/v1/devotees?select=*` from any signed-in
-- session returned the whole directory including contact details.
--
-- Fix, in three parts:
--
--   1. Withdraw the column privilege for the sensitive columns, so the API
--      cannot serve them to a normal session at all. Row visibility is
--      unchanged: names, photos and admin badges are needed all over the
--      app (comment authors, approval rows, message threads), so the
--      policy stays as it is.
--   2. A `devotee_directory` view with just the safe columns, which is what
--      the app now reads. It is `security_invoker = on`, so the caller's
--      own RLS and column privileges still apply — the view is a
--      convenience, not a way around anything, and a column added to
--      `devotees` later stays out of the directory until someone puts it
--      there deliberately.
--   3. Two security definer functions for the cases that legitimately need
--      the full row: `my_devotee_profile()` (your own row — the profile
--      screen and the `useProfile` hook) and `admin_devotee_directory()`
--      (the admin view of the directory, gated on is_admin()).
--
-- Note the split between the two: the view is invoker-rights precisely
-- because it must NOT see more than its caller, while the two functions are
-- definer-rights because seeing more than the caller's column privileges is
-- exactly their job — each one re-establishes the boundary itself, by
-- filtering to auth.uid() or by checking is_admin().
--
-- DEPLOY ORDER MATTERS — SHIP THE APP FIRST. This migration makes
-- `select("*")` on `devotees` a permission error (42501), and any build
-- that still does that will fail on its profile and directory screens the
-- moment this runs. The matching client changes are in the same commit
-- (packages/api/src/queries/devotees.ts and the devotees screen); the
-- darshan feature, which exists only on the live project and not in this
-- repo, has not been checked for `select *` on devotees at all.
--
-- So: deploy a build containing those changes, *then* run this once in the
-- Supabase SQL editor for the live project. If something does break, the
-- fix is immediate — re-grant the four columns:
--
--   grant select (email, mobile, age, appsheet_id) on devotees
--     to authenticated;

-- =========================================================================
-- 1. Sensitive columns are not readable by a normal session
-- =========================================================================
-- Same mechanics as the is_admin write grant in
-- 2026-08-09-fix-privilege-escalation-and-rls-gaps.sql: Postgres cannot
-- subtract a column from a table-wide grant, so SELECT is revoked and
-- re-granted column by column. The kept-column list is again computed from
-- the catalog rather than hard-coded, so columns that exist only on the
-- live project (see docs/follow-up.md) keep working — only the four named
-- below are withdrawn.
--
-- MAINTENANCE: a column added to devotees after this runs is NOT readable
-- by clients until it is granted. Add `grant select (new_col) on devotees
-- to authenticated;` to the migration that adds it — and if the column is
-- personal data, deliberately don't.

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
    and attname not in ('email', 'mobile', 'age', 'appsheet_id');

  revoke select on public.devotees from anon, authenticated;
  execute format('grant select (%s) on public.devotees to authenticated', v_columns);
end $$;

-- =========================================================================
-- 2. devotee_directory view — what the app reads
-- =========================================================================
-- Every screen that shows someone *else* (comment authors, approval rows,
-- admin message threads, the directory list) reads this instead of the
-- table. security_invoker = on: RLS and column privileges are still the
-- caller's, so this grants nothing on its own.

create view devotee_directory with (security_invoker = on) as
  select
    id,
    name,
    gender,
    avatar_url,
    is_admin,
    created_at
  from devotees;

revoke all on devotee_directory from anon;
grant select on devotee_directory to authenticated;

-- =========================================================================
-- 3a. my_devotee_profile() — your own row, in full
-- =========================================================================
-- The profile screen and useProfile() need the caller's own email/mobile/
-- age, which the column grant above no longer allows through the table.
-- Definer-rights, hard-filtered to auth.uid(): it cannot return anyone
-- else's row regardless of how it is called. Returns no row (not an error)
-- for a session with no devotees row yet — that is the signal
-- fetchOrCreateDevotee uses to self-provision on first login.

create function my_devotee_profile()
returns setof devotees
language sql
security definer
stable
set search_path = public
as $$
  select d.* from devotees d where d.id = auth.uid();
$$;

revoke execute on function my_devotee_profile() from public, anon;
grant execute on function my_devotee_profile() to authenticated;

-- =========================================================================
-- 3b. admin_devotee_directory() — the full directory, for admins
-- =========================================================================
-- Keeps the admin standing principle intact: admins still see contact
-- details for everyone, they just come through a function that checks
-- is_admin() rather than through a column grant that cannot check anything.
-- The check is the whole protection here, since definer-rights bypasses
-- both RLS and the column grants.

create function admin_devotee_directory()
returns setof devotees
language plpgsql
security definer
stable
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'Admins only.';
  end if;

  return query select d.* from devotees d order by d.name;
end;
$$;

revoke execute on function admin_devotee_directory() from public, anon;
grant execute on function admin_devotee_directory() to authenticated;
