-- ===========================================================================
-- Devotee permissions (role-based access control)
-- ===========================================================================
--
-- Until now access was all-or-nothing: devotees.is_admin, plus a
-- devotees.role column (scanner | viewer) for check-in. This replaces the
-- role column with feature-level permissions that an admin grants one by
-- one, in any combination:
--
--   permissions            the list of permission keys (add a row to add one)
--   devotee_permissions    which devotee holds which permission
--   has_permission(key)    true for admins, or when the caller holds `key`
--
-- Admins inherit every permission. Managing devotees (granting permissions,
-- making admins, removing someone) and the Contact Admin inbox stay
-- admin-only and are deliberately not permissions.
--
-- "Removing" a devotee is a soft remove: devotees.removed_at is set, their
-- permissions and admin flag are cleared, and a restrictive policy on every
-- table shuts them out of the database even with a still-valid session.
-- Their history (seva, bookings, comments) is kept and an admin can restore
-- them. A hard delete would not keep them out anyway: the next Google
-- sign-in would create a fresh devotee row.
--
-- Safe to run more than once.

-- =========================================================================
-- 1. Tables
-- =========================================================================

create table if not exists permissions (
  key text primary key,
  label text not null,
  description text,
  sort_order integer not null default 0
);

insert into permissions (key, label, description, sort_order) values
  ('manage_prasadam', 'Prasadam check-in', 'Scan passes at the prasadam counter.', 10),
  ('manage_attendance', 'Event entry check-in', 'Scan passes at the event entrance.', 20),
  ('manage_events', 'Events & forms', 'Create and edit events, registration forms and dropdown lists; see registrations and counts.', 30),
  ('view_event_reports', 'Event reports', 'See event registration and check-in counts, without editing.', 40),
  ('manage_seva', 'Seva', 'Create seva opportunities, approve volunteers and manage the Daily Seva schedule.', 50),
  ('manage_classes', 'Classes', 'Add, edit and remove video and audio classes and their sections.', 60),
  ('manage_darshan', 'Darshan', 'Publish, edit and delete darshan photos.', 70),
  ('manage_announcements', 'Notices', 'Send notices and moderate their comments.', 80),
  ('manage_yatras', 'Yatras', 'Add, edit and remove yatras.', 90)
on conflict (key) do update
  set label = excluded.label, description = excluded.description, sort_order = excluded.sort_order;

create table if not exists devotee_permissions (
  devotee_id uuid not null references devotees (id) on delete cascade,
  permission text not null references permissions (key) on delete cascade on update cascade,
  granted_by uuid references devotees (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (devotee_id, permission)
);

create index if not exists devotee_permissions_permission_idx on devotee_permissions (permission);

alter table devotees add column if not exists removed_at timestamptz;
alter table devotees add column if not exists removed_by uuid references devotees (id) on delete set null;

-- =========================================================================
-- 2. Helper functions
-- =========================================================================

-- A removed admin is no longer an admin.
create or replace function is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(
    (select d.is_admin and d.removed_at is null from devotees d where d.id = auth.uid()),
    false
  );
$$;

create or replace function is_removed()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (select 1 from devotees d where d.id = auth.uid() and d.removed_at is not null);
$$;
grant execute on function is_removed() to authenticated;

create or replace function has_permission(p text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select is_admin() or exists (
    select 1
    from devotee_permissions dp
    join devotees d on d.id = dp.devotee_id
    where dp.devotee_id = auth.uid() and dp.permission = p and d.removed_at is null
  );
$$;
grant execute on function has_permission(text) to authenticated;

create or replace function has_any_permission(ps text[])
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select is_admin() or exists (
    select 1
    from devotee_permissions dp
    join devotees d on d.id = dp.devotee_id
    where dp.devotee_id = auth.uid() and dp.permission = any (ps) and d.removed_at is null
  );
$$;
grant execute on function has_any_permission(text[]) to authenticated;

-- What the app loads to decide which screens and buttons to show. Admins
-- get every key, so the app never has to special-case them.
create or replace function my_permissions()
returns text[]
language sql
security definer
stable
set search_path = public
as $$
  select case
    when is_removed() then array[]::text[]
    when is_admin() then coalesce((select array_agg(key order by sort_order) from permissions), array[]::text[])
    else coalesce(
      (select array_agg(dp.permission order by p.sort_order)
       from devotee_permissions dp join permissions p on p.key = dp.permission
       where dp.devotee_id = auth.uid()),
      array[]::text[]
    )
  end;
$$;
grant execute on function my_permissions() to authenticated;

-- =========================================================================
-- 3. Move the old roles over, then retire devotees.role
-- =========================================================================

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'devotees' and column_name = 'role'
  ) then
    insert into devotee_permissions (devotee_id, permission)
      select id, unnest(array['manage_attendance', 'manage_prasadam']) from devotees where role = 'scanner'
    on conflict do nothing;
    insert into devotee_permissions (devotee_id, permission)
      select id, 'view_event_reports' from devotees where role = 'viewer'
    on conflict do nothing;
  end if;
end $$;

-- The old guard triggers mention devotees.role; replace them before the
-- column goes.
create or replace function devotees_guard_privileges()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.is_admin is distinct from old.is_admin
      or new.removed_at is distinct from old.removed_at
      or new.removed_by is distinct from old.removed_by)
     and not is_admin()
     -- Lets the SQL editor / service role (no signed-in user) still change them.
     and auth.uid() is not null then
    raise exception 'Only admins can change admin access or remove devotees';
  end if;
  return new;
end;
$$;

create or replace function devotees_guard_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.is_admin or new.removed_at is not null) and not is_admin() and auth.uid() is not null then
    raise exception 'Only admins can grant admin access';
  end if;
  return new;
end;
$$;

drop trigger if exists devotees_guard_privileges on devotees;
create trigger devotees_guard_privileges
  before update on devotees
  for each row execute function devotees_guard_privileges();

drop trigger if exists devotees_guard_insert on devotees;
create trigger devotees_guard_insert
  before insert on devotees
  for each row execute function devotees_guard_insert();

-- Kept for app builds that still call them; now derived from permissions.
create or replace function app_role()
returns text
language sql
security definer
stable
set search_path = public
as $$
  select case
    when is_admin() then 'admin'
    when has_any_permission(array['manage_attendance', 'manage_prasadam']) then 'scanner'
    when has_permission('view_event_reports') then 'viewer'
    else null
  end;
$$;

create or replace function can_scan()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select has_any_permission(array['manage_attendance', 'manage_prasadam']);
$$;

create or replace function can_view_summaries()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select has_any_permission(array['manage_events', 'view_event_reports']);
$$;

alter table devotees drop constraint if exists devotees_role_check;
alter table devotees drop column if exists role;

-- =========================================================================
-- 4. Admin actions on devotees
-- =========================================================================

-- Back to a standard devotee: every permission and admin access removed.
create or replace function reset_devotee_access(target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'Only admins can change devotee access' using errcode = '42501';
  end if;
  if target = auth.uid() then
    raise exception 'You can''t remove your own admin access';
  end if;
  delete from devotee_permissions where devotee_id = target;
  update devotees set is_admin = false where id = target;
end;
$$;
grant execute on function reset_devotee_access(uuid) to authenticated;

create or replace function remove_devotee(target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'Only admins can remove devotees' using errcode = '42501';
  end if;
  if target = auth.uid() then
    raise exception 'You can''t remove yourself';
  end if;
  delete from devotee_permissions where devotee_id = target;
  update devotees
    set is_admin = false, removed_at = now(), removed_by = auth.uid()
    where id = target and removed_at is null;
  -- Their phones should stop getting pushes straight away.
  delete from device_push_tokens where devotee_id = target;
end;
$$;
grant execute on function remove_devotee(uuid) to authenticated;

create or replace function restore_devotee(target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin() then
    raise exception 'Only admins can restore devotees' using errcode = '42501';
  end if;
  update devotees set removed_at = null, removed_by = null where id = target;
end;
$$;
grant execute on function restore_devotee(uuid) to authenticated;

-- An admin can't take away their own admin access by accident.
create or replace function devotees_guard_self_demote()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.is_admin and not new.is_admin and new.id = auth.uid() then
    raise exception 'You can''t remove your own admin access';
  end if;
  return new;
end;
$$;

drop trigger if exists devotees_guard_self_demote on devotees;
create trigger devotees_guard_self_demote
  before update on devotees
  for each row execute function devotees_guard_self_demote();

-- =========================================================================
-- 5. Row level security
-- =========================================================================
-- `(select has_permission(...))` rather than a bare call: Postgres then
-- evaluates it once per statement instead of once per row.

alter table permissions enable row level security;
alter table devotee_permissions enable row level security;

drop policy if exists permissions_select on permissions;
create policy permissions_select on permissions for select using (auth.uid() is not null);
drop policy if exists permissions_admin on permissions;
create policy permissions_admin on permissions for all using ((select is_admin())) with check ((select is_admin()));

-- A devotee sees their own grants; admins see and change everyone's.
drop policy if exists devotee_permissions_select on devotee_permissions;
create policy devotee_permissions_select on devotee_permissions
  for select using (devotee_id = auth.uid() or (select is_admin()));
drop policy if exists devotee_permissions_insert on devotee_permissions;
create policy devotee_permissions_insert on devotee_permissions
  for insert with check ((select is_admin()));
drop policy if exists devotee_permissions_delete on devotee_permissions;
create policy devotee_permissions_delete on devotee_permissions
  for delete using ((select is_admin()));

-- devotees: deleting rows is replaced by remove_devotee(); no one deletes
-- through the API any more (the service role still can).
drop policy if exists devotees_delete on devotees;

-- services / volunteers / comments -> manage_seva
drop policy if exists services_insert on services;
create policy services_insert on services for insert with check ((select has_permission('manage_seva')));
drop policy if exists services_update on services;
create policy services_update on services for update using ((select has_permission('manage_seva')));
drop policy if exists services_delete on services;
create policy services_delete on services for delete using ((select has_permission('manage_seva')));

drop policy if exists service_volunteers_select on service_volunteers;
create policy service_volunteers_select on service_volunteers
  for select using ((select has_permission('manage_seva')) or devotee_id = auth.uid());
drop policy if exists service_volunteers_insert on service_volunteers;
create policy service_volunteers_insert on service_volunteers
  for insert with check ((select has_permission('manage_seva')) or devotee_id = auth.uid());
drop policy if exists service_volunteers_update on service_volunteers;
create policy service_volunteers_update on service_volunteers
  for update using ((select has_permission('manage_seva')));
drop policy if exists service_volunteers_delete on service_volunteers;
create policy service_volunteers_delete on service_volunteers
  for delete using ((select has_permission('manage_seva')));

drop policy if exists service_comments_select on service_comments;
create policy service_comments_select on service_comments
  for select using (
    (select has_permission('manage_seva'))
    or exists (
      select 1 from service_volunteers sv
      where sv.service_id = service_comments.service_id and sv.devotee_id = auth.uid()
    )
  );
drop policy if exists service_comments_insert on service_comments;
create policy service_comments_insert on service_comments
  for insert with check (
    (select has_permission('manage_seva'))
    or (
      devotee_id = auth.uid()
      and exists (
        select 1 from service_volunteers sv
        where sv.service_id = service_comments.service_id and sv.devotee_id = auth.uid()
      )
    )
  );
drop policy if exists service_comments_delete on service_comments;
create policy service_comments_delete on service_comments
  for delete using ((select has_permission('manage_seva')));

-- daily seva -> manage_seva
drop policy if exists daily_sevas_insert on daily_sevas;
create policy daily_sevas_insert on daily_sevas for insert with check ((select has_permission('manage_seva')));
drop policy if exists daily_sevas_update on daily_sevas;
create policy daily_sevas_update on daily_sevas for update using ((select has_permission('manage_seva')));
drop policy if exists daily_sevas_delete on daily_sevas;
create policy daily_sevas_delete on daily_sevas for delete using ((select has_permission('manage_seva')));

drop policy if exists daily_seva_bookings_select on daily_seva_bookings;
create policy daily_seva_bookings_select on daily_seva_bookings
  for select using ((select has_permission('manage_seva')) or devotee_id = auth.uid());
drop policy if exists daily_seva_bookings_insert on daily_seva_bookings;
create policy daily_seva_bookings_insert on daily_seva_bookings
  for insert with check ((select has_permission('manage_seva')) or devotee_id = auth.uid());
drop policy if exists daily_seva_bookings_update on daily_seva_bookings;
create policy daily_seva_bookings_update on daily_seva_bookings
  for update using ((select has_permission('manage_seva')));
drop policy if exists daily_seva_bookings_delete on daily_seva_bookings;
create policy daily_seva_bookings_delete on daily_seva_bookings
  for delete using ((select has_permission('manage_seva')) or devotee_id = auth.uid());

-- classes, sections, audio -> manage_classes
drop policy if exists classes_insert on classes;
create policy classes_insert on classes
  for insert with check ((select has_permission('manage_classes')) and created_by = auth.uid());
drop policy if exists classes_update on classes;
create policy classes_update on classes for update using ((select has_permission('manage_classes')));
drop policy if exists classes_delete on classes;
create policy classes_delete on classes for delete using ((select has_permission('manage_classes')));

drop policy if exists class_sections_insert on class_sections;
create policy class_sections_insert on class_sections for insert with check ((select has_permission('manage_classes')));
drop policy if exists class_sections_update on class_sections;
create policy class_sections_update on class_sections for update using ((select has_permission('manage_classes')));
drop policy if exists class_sections_delete on class_sections;
create policy class_sections_delete on class_sections for delete using ((select has_permission('manage_classes')));

drop policy if exists audio_folders_insert on audio_folders;
create policy audio_folders_insert on audio_folders for insert with check ((select has_permission('manage_classes')));
drop policy if exists audio_folders_update on audio_folders;
create policy audio_folders_update on audio_folders for update using ((select has_permission('manage_classes')));
drop policy if exists audio_folders_delete on audio_folders;
create policy audio_folders_delete on audio_folders for delete using ((select has_permission('manage_classes')));

drop policy if exists audio_tracks_insert on audio_tracks;
create policy audio_tracks_insert on audio_tracks for insert with check ((select has_permission('manage_classes')));
drop policy if exists audio_tracks_update on audio_tracks;
create policy audio_tracks_update on audio_tracks for update using ((select has_permission('manage_classes')));
drop policy if exists audio_tracks_delete on audio_tracks;
create policy audio_tracks_delete on audio_tracks for delete using ((select has_permission('manage_classes')));

drop policy if exists audio_admin_insert on storage.objects;
create policy audio_admin_insert on storage.objects
  for insert with check (bucket_id = 'audio' and (select has_permission('manage_classes')));
drop policy if exists audio_admin_update on storage.objects;
create policy audio_admin_update on storage.objects
  for update using (bucket_id = 'audio' and (select has_permission('manage_classes')));
drop policy if exists audio_admin_delete on storage.objects;
create policy audio_admin_delete on storage.objects
  for delete using (bucket_id = 'audio' and (select has_permission('manage_classes')));

-- yatras -> manage_yatras
drop policy if exists yatras_insert on yatras;
create policy yatras_insert on yatras for insert with check ((select has_permission('manage_yatras')));
drop policy if exists yatras_update on yatras;
create policy yatras_update on yatras for update using ((select has_permission('manage_yatras')));
drop policy if exists yatras_delete on yatras;
create policy yatras_delete on yatras for delete using ((select has_permission('manage_yatras')));

-- darshans -> manage_darshan
drop policy if exists darshans_select on darshans;
create policy darshans_select on darshans
  for select using ((select has_permission('manage_darshan')) or is_published = true or created_by = auth.uid());
drop policy if exists darshans_update on darshans;
create policy darshans_update on darshans
  for update using ((select has_permission('manage_darshan')) or (created_by = auth.uid() and is_published = false));
drop policy if exists darshans_delete on darshans;
create policy darshans_delete on darshans
  for delete using ((select has_permission('manage_darshan')) or (created_by = auth.uid() and is_published = false));

drop policy if exists darshan_images_owner_or_admin_update on storage.objects;
create policy darshan_images_owner_or_admin_update on storage.objects
  for update using (
    bucket_id = 'darshan-images'
    and ((select has_permission('manage_darshan')) or (storage.foldername(name))[1] = auth.uid()::text)
  );
drop policy if exists darshan_images_owner_or_admin_delete on storage.objects;
create policy darshan_images_owner_or_admin_delete on storage.objects
  for delete using (
    bucket_id = 'darshan-images'
    and ((select has_permission('manage_darshan')) or (storage.foldername(name))[1] = auth.uid()::text)
  );

-- notices -> manage_announcements. Personal (targeted) reminders stay
-- visible to their recipient and admins only.
drop policy if exists notifications_insert on notifications;
create policy notifications_insert on notifications
  for insert with check ((select has_permission('manage_announcements')));
drop policy if exists notifications_update on notifications;
create policy notifications_update on notifications
  for update using ((select has_permission('manage_announcements')));
drop policy if exists notifications_delete on notifications;
create policy notifications_delete on notifications
  for delete using ((select has_permission('manage_announcements')));

drop policy if exists notification_comments_delete on notification_comments;
create policy notification_comments_delete on notification_comments
  for delete using ((select has_permission('manage_announcements')));

-- events & forms -> manage_events. Check-in volunteers and report viewers
-- may read the event list so they can pick an event.
drop policy if exists events_select on events;
create policy events_select on events
  for select using ((select has_any_permission(array['manage_events', 'view_event_reports', 'manage_attendance', 'manage_prasadam'])));
drop policy if exists events_write on events;
create policy events_write on events
  for all using ((select has_permission('manage_events'))) with check ((select has_permission('manage_events')));

drop policy if exists seva_types_select on seva_types;
create policy seva_types_select on seva_types
  for select using ((select has_any_permission(array['manage_events', 'view_event_reports'])));
drop policy if exists seva_types_write on seva_types;
create policy seva_types_write on seva_types
  for all using ((select has_permission('manage_events'))) with check ((select has_permission('manage_events')));

drop policy if exists event_seva_select on event_seva;
create policy event_seva_select on event_seva
  for select using ((select has_any_permission(array['manage_events', 'view_event_reports'])));
drop policy if exists event_seva_write on event_seva;
create policy event_seva_write on event_seva
  for all using ((select has_permission('manage_events'))) with check ((select has_permission('manage_events')));

drop policy if exists forms_admin on forms;
create policy forms_admin on forms
  for all using ((select has_permission('manage_events'))) with check ((select has_permission('manage_events')));
drop policy if exists registrations_admin on registrations;
create policy registrations_admin on registrations
  for all using ((select has_permission('manage_events'))) with check ((select has_permission('manage_events')));
drop policy if exists check_ins_admin on check_ins;
create policy check_ins_admin on check_ins
  for all using ((select has_permission('manage_events'))) with check ((select has_permission('manage_events')));
drop policy if exists event_volunteers_admin on event_volunteers;
create policy event_volunteers_admin on event_volunteers
  for all using ((select has_permission('manage_events'))) with check ((select has_permission('manage_events')));
drop policy if exists email_log_admin on email_log;
create policy email_log_admin on email_log
  for all using ((select has_permission('manage_events'))) with check ((select has_permission('manage_events')));
drop policy if exists event_photos_admin on event_photos;
create policy event_photos_admin on event_photos
  for all using ((select has_permission('manage_events'))) with check ((select has_permission('manage_events')));
drop policy if exists app_settings_admin on app_settings;
create policy app_settings_admin on app_settings
  for all using ((select has_permission('manage_events'))) with check ((select has_permission('manage_events')));
drop policy if exists feedback_responses_admin on feedback_responses;
create policy feedback_responses_admin on feedback_responses
  for all using ((select has_permission('manage_events'))) with check ((select has_permission('manage_events')));

-- =========================================================================
-- 6. Removed devotees are shut out everywhere
-- =========================================================================
-- A restrictive policy is ANDed with the permissive ones above, so this
-- one rule covers every table without touching each table's own policies.
-- Only the signed-in role is affected: published darshans stay readable to
-- anon. On devotees a removed person can still read their own row, which is
-- how the app learns to show "your access was removed" and sign them out.

do $$
declare
  t record;
begin
  for t in
    select c.relname
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity and c.relname <> 'devotees'
  loop
    execute format('drop policy if exists %I on %I', t.relname || '_not_removed', t.relname);
    execute format(
      'create policy %I on %I as restrictive for all to authenticated using (not (select is_removed())) with check (not (select is_removed()))',
      t.relname || '_not_removed', t.relname
    );
  end loop;
end $$;

drop policy if exists devotees_not_removed on devotees;
create policy devotees_not_removed on devotees
  as restrictive for all to authenticated
  using (not (select is_removed()) or id = auth.uid())
  with check (not (select is_removed()));

drop policy if exists storage_not_removed on storage.objects;
create policy storage_not_removed on storage.objects
  as restrictive for all to authenticated
  using (not (select is_removed()))
  with check (not (select is_removed()));

-- =========================================================================
-- 7. Check-in: each scan type needs its own permission
-- =========================================================================

create or replace function check_in(scanned text, scan_type text, for_event uuid default null)
returns jsonb
language plpgsql
security definer
volatile
set search_path = public
as $$
declare
  v_value text := btrim(coalesce(scanned, ''));
  v_code text;
  r registrations;
  v_event_name text;
  v_existing check_ins;
begin
  if scan_type not in ('event', 'prasad') then
    raise exception 'Unknown scan type %', scan_type;
  end if;
  if not has_permission(case scan_type when 'prasad' then 'manage_prasadam' else 'manage_attendance' end) then
    return jsonb_build_object('result', 'not_allowed');
  end if;

  if v_value ~* '^https?://' or v_value ~* '/f/[a-z0-9]+' then
    return jsonb_build_object('result', 'form_link');
  end if;

  if v_value ~* '^SSF:REG:' then
    v_code := upper(substr(v_value, 9));
  else
    -- Lets a volunteer type the code under the QR if the camera struggles.
    v_code := upper(v_value);
  end if;

  select * into r from registrations where code = v_code;
  if not found then
    return jsonb_build_object('result', 'invalid');
  end if;
  if r.status = 'duplicate' then
    return jsonb_build_object('result', 'invalid');
  end if;

  select name into v_event_name from events where id = r.event_id;

  if for_event is not null and r.event_id is distinct from for_event then
    return jsonb_build_object('result', 'wrong_event', 'name', r.name, 'event', v_event_name);
  end if;

  insert into check_ins (registration_id, event_id, type, scanned_by)
  values (r.id, r.event_id, scan_type, auth.uid())
  on conflict (registration_id, type) do nothing;

  if not found then
    select * into v_existing from check_ins where registration_id = r.id and type = scan_type;
    return jsonb_build_object(
      'result', 'already', 'name', r.name, 'event', v_event_name,
      'scanned_at', v_existing.scanned_at
    );
  end if;

  return jsonb_build_object('result', 'checked_in', 'name', r.name, 'event', v_event_name, 'prasad', r.prasad);
end;
$$;
grant execute on function check_in(text, text, uuid) to authenticated;
