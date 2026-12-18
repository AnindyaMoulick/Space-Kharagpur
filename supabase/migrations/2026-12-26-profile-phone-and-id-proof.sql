-- ===========================================================================
-- Profile & Yatra: editable phone number (devotees.mobile) + private Aadhaar
-- card number (no government ID photo uploads or storage bucket)
-- ===========================================================================
--
-- 1. devotees.mobile already exists, but devotees uses column-level grants
--    for authenticated users so ensure insert/update on mobile are granted.
-- 2. Private Aadhaar card number lives in its own table (`devotee_id_proofs`),
--    NOT on `devotees` (which every signed-in devotee can read for the
--    directory and seva screens). Only the devotee themselves, admins
--    (is_admin()), and Yatra organisers (has_permission('manage_yatras'),
--    which includes admins) can read it.
-- 3. Basic family members without app logins (`family_links`) also get an
--    optional `aadhaar_number` column for Yatra registration.
-- 4. Removes any previously created `id-proofs` storage bucket/policies and
--    obsolete columns (`id_type`, `id_number`, `photo_path`) so no Gov ID
--    photos are stored.
--
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Phone number column grants
-- ---------------------------------------------------------------------------

grant insert (mobile) on devotees to authenticated;
grant update (mobile) on devotees to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Private Aadhaar number table (`devotee_id_proofs`)
-- ---------------------------------------------------------------------------

create table if not exists devotee_id_proofs (
  devotee_id uuid primary key references devotees (id) on delete cascade,
  aadhaar_number text check (aadhaar_number is null or aadhaar_number ~ '^\d{12}$'),
  updated_at timestamptz not null default now()
);

-- Upgrade path if an older version of this migration (with id_type / id_number
-- / photo_path) was already applied on the live database.
alter table devotee_id_proofs add column if not exists aadhaar_number text;

do $$
declare
  has_id_number boolean;
  has_id_type boolean;
begin
  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'devotee_id_proofs' and column_name = 'id_number'
  ) into has_id_number;
  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'devotee_id_proofs' and column_name = 'id_type'
  ) into has_id_type;

  if has_id_number and has_id_type then
    execute $sql$
      update devotee_id_proofs
      set aadhaar_number = regexp_replace(id_number, '[^0-9]', '', 'g')
      where aadhaar_number is null
        and (id_type is null or id_type = 'aadhaar')
        and regexp_replace(coalesce(id_number, ''), '[^0-9]', '', 'g') ~ '^\d{12}$'
    $sql$;
  elsif has_id_number then
    execute $sql$
      update devotee_id_proofs
      set aadhaar_number = regexp_replace(id_number, '[^0-9]', '', 'g')
      where aadhaar_number is null
        and regexp_replace(coalesce(id_number, ''), '[^0-9]', '', 'g') ~ '^\d{12}$'
    $sql$;
  end if;
end $$;

alter table devotee_id_proofs
  drop column if exists id_type,
  drop column if exists id_number,
  drop column if exists photo_path;

alter table devotee_id_proofs drop constraint if exists devotee_id_proofs_aadhaar_number_check;
alter table devotee_id_proofs
  add constraint devotee_id_proofs_aadhaar_number_check
  check (aadhaar_number is null or aadhaar_number ~ '^\d{12}$');

create or replace function touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists devotee_id_proofs_touch on devotee_id_proofs;
create trigger devotee_id_proofs_touch
  before update on devotee_id_proofs
  for each row execute function touch_updated_at();

grant select, insert, update, delete on devotee_id_proofs to authenticated;

alter table devotee_id_proofs enable row level security;

drop policy if exists devotee_id_proofs_select on devotee_id_proofs;
create policy devotee_id_proofs_select on devotee_id_proofs
  for select to authenticated
  using (devotee_id = auth.uid() or has_permission('manage_yatras'));

drop policy if exists devotee_id_proofs_insert on devotee_id_proofs;
create policy devotee_id_proofs_insert on devotee_id_proofs
  for insert to authenticated
  with check (devotee_id = auth.uid() or is_admin());

drop policy if exists devotee_id_proofs_update on devotee_id_proofs;
create policy devotee_id_proofs_update on devotee_id_proofs
  for update to authenticated
  using (devotee_id = auth.uid() or is_admin())
  with check (devotee_id = auth.uid() or is_admin());

drop policy if exists devotee_id_proofs_delete on devotee_id_proofs;
create policy devotee_id_proofs_delete on devotee_id_proofs
  for delete to authenticated
  using (devotee_id = auth.uid() or is_admin());

-- Removed devotees are shut out of every table (2026-12-12-devotee-permissions.sql).
drop policy if exists devotee_id_proofs_not_removed on devotee_id_proofs;
create policy devotee_id_proofs_not_removed on devotee_id_proofs
  as restrictive for all to authenticated
  using (not (select is_removed())) with check (not (select is_removed()));

-- ---------------------------------------------------------------------------
-- 3. Optional Aadhaar number for non-app family members (`family_links`)
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regclass('public.family_links') is not null then
    alter table family_links add column if not exists aadhaar_number text;
    alter table family_links drop constraint if exists family_links_aadhaar_number_check;
    alter table family_links
      add constraint family_links_aadhaar_number_check
      check (aadhaar_number is null or aadhaar_number ~ '^\d{12}$');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Clean up any legacy `id-proofs` storage policies
-- ---------------------------------------------------------------------------
-- Note: Supabase blocks `DELETE FROM storage.objects / storage.buckets` via
-- SQL (`storage.protect_delete()`). If the `id-proofs` bucket was created
-- earlier, empty and delete it from Supabase Dashboard → Storage.

drop policy if exists id_proofs_select on storage.objects;
drop policy if exists id_proofs_insert on storage.objects;
drop policy if exists id_proofs_update on storage.objects;
drop policy if exists id_proofs_delete on storage.objects;
