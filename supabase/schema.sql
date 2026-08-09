-- Space Kharagpur — database schema
-- Tables, is_admin() helper, RLS policies, indexes.
-- Admin standing principle: every policy is "is_admin() OR <normal condition>", never a hard block for admin.

-- =========================================================================
-- Tables
-- =========================================================================

create table devotees (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null,
  email text not null,
  mobile text,
  appsheet_id text,
  gender text check (gender in ('male', 'female')),
  age integer check (age > 0 and age < 130),
  avatar_url text,
  is_admin boolean not null default false,
  -- Opt-in for the "new Darshan published" push notification — see the
  -- darshans/device_push_tokens tables below.
  darshan_notifications_enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table services (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  type text not null check (type in ('open', 'closed')),
  capacity integer,
  deadline timestamptz,
  created_at timestamptz not null default now()
);

create table service_volunteers (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references services (id) on delete cascade,
  devotee_id uuid not null references devotees (id) on delete cascade,
  status text not null check (status in ('confirmed', 'pending', 'rejected')),
  -- Set by the devotee to stop further deadline reminders for their own
  -- assignment; the reminder_*_sent flags dedupe the automated 24h/12h/5h/1h
  -- reminders (see send_due_service_reminders()) so each fires exactly once.
  completed_at timestamptz,
  reminder_24h_sent boolean not null default false,
  reminder_12h_sent boolean not null default false,
  reminder_5h_sent boolean not null default false,
  reminder_1h_sent boolean not null default false,
  created_at timestamptz not null default now(),
  unique (service_id, devotee_id)
);

create table service_comments (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references services (id) on delete cascade,
  devotee_id uuid not null references devotees (id) on delete cascade,
  message text not null,
  parent_comment_id uuid references service_comments (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table classes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  tag text,
  youtube_id text not null,
  created_at timestamptz not null default now()
);

create table yatras (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  appsheet_deep_link text,
  created_at timestamptz not null default now()
);

create table audio_folders (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table audio_tracks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  -- Ungrouped ("Add audio" with no folder chosen) is folder_id null, not a
  -- special sentinel row — deleting a folder ungroups its tracks rather
  -- than deleting them (on delete set null, not cascade).
  folder_id uuid references audio_folders (id) on delete set null,
  storage_path text not null,
  created_at timestamptz not null default now()
);

-- Deity Darshan: daily Deity photographs, added by any signed-in devotee
-- (not admin-only), reviewed before going public. The one table in this
-- schema anon gets a read policy on (darshans_select below) — devotees and
-- drop-in visitors alike should be able to see today's Darshan without
-- signing in first.
create table darshans (
  id uuid primary key default gen_random_uuid(),
  darshan_date date not null,
  slot text not null check (
    slot in ('mangala_aarti', 'shringar', 'raj_bhoga', 'dhoop', 'sandhya', 'shayana', 'special')
  ),
  title text,
  caption text,
  -- Path within the "darshan-images" storage bucket, not a full URL.
  image_path text not null,
  thumb_path text,
  width int,
  height int,
  -- Whoever added this. Null means the uploader's account was later
  -- deleted; the darshan itself outlives that.
  created_by uuid references devotees (id) on delete set null,
  -- Visible to nobody but the uploader and admins until this is true —
  -- every submission is reviewed before it's public, admin-added or not.
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  unique (darshan_date, slot)
);

-- devotee_id (not a direct auth.users reference) to match every other
-- per-devotee table in this schema — devotees.id already is the auth.users
-- id 1:1.
create table darshan_favorites (
  devotee_id uuid not null references devotees (id) on delete cascade,
  darshan_id uuid not null references darshans (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (devotee_id, darshan_id)
);

-- One row per (devotee, device); expo_push_token is globally unique since
-- Expo issues one per installation, not per account.
create table device_push_tokens (
  id uuid primary key default gen_random_uuid(),
  devotee_id uuid not null references devotees (id) on delete cascade,
  expo_push_token text not null unique,
  platform text not null check (platform in ('ios', 'android', 'web')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('general', 'reminder')),
  message text not null,
  service_id uuid references services (id) on delete cascade,
  yatra_id uuid references yatras (id) on delete cascade,
  -- null = system-generated (e.g. an automated deadline reminder), not a
  -- devotee-authored broadcast.
  sent_by uuid references devotees (id),
  -- null = broadcast to everyone (the original behavior); set = personal,
  -- visible only to that devotee (and admins) — used for automated
  -- per-volunteer deadline reminders so they don't spam every devotee.
  recipient_devotee_id uuid references devotees (id) on delete cascade,
  send_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_single_link check (
    not (service_id is not null and yatra_id is not null)
  )
);

create table notification_comments (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references notifications (id) on delete cascade,
  devotee_id uuid not null references devotees (id) on delete cascade,
  message text not null,
  parent_comment_id uuid references notification_comments (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- One shared thread per devotee with the admin team — not 1:1 with a
-- specific admin. `devotee_id` identifies whose thread this is; `sender_id`
-- is whoever actually wrote this particular message (the devotee, or any
-- admin replying on behalf of the team).
create table admin_messages (
  id uuid primary key default gen_random_uuid(),
  devotee_id uuid not null references devotees (id) on delete cascade,
  sender_id uuid not null references devotees (id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now()
);

-- =========================================================================
-- is_admin() helper
-- =========================================================================
-- security definer so it can read devotees regardless of the caller's RLS
-- visibility into that table; stable since it only depends on auth.uid()
-- within a single statement.

create function is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(
    (select d.is_admin from devotees d where d.id = auth.uid()),
    false
  );
$$;

-- =========================================================================
-- mark_service_volunteer_completed() helper
-- =========================================================================
-- service_volunteers_update is admin-only (a devotee self-updating their
-- own row could otherwise flip their own `status` from pending to
-- confirmed). This function is the one narrow exception: it lets a devotee
-- set completed_at on their own row only, nothing else, stopping further
-- deadline reminders for that assignment.

create function mark_service_volunteer_completed(volunteer_id uuid)
returns service_volunteers
language plpgsql
security definer
set search_path = public
as $$
declare
  result service_volunteers;
begin
  update service_volunteers
  set completed_at = now()
  where id = volunteer_id
    and devotee_id = auth.uid()
  returning * into result;

  if result.id is null then
    raise exception 'Not found, or not your own assignment';
  end if;

  return result;
end;
$$;

grant execute on function mark_service_volunteer_completed(uuid) to authenticated;

-- =========================================================================
-- apply_to_service() helper
-- =========================================================================
-- The capacity check (confirmed count vs. services.capacity) has to run
-- with elevated privilege: service_volunteers_select only lets a devotee
-- see their own rows, so a plain client-side count query can never see
-- *other* devotees' confirmed rows and would always undercount. Locking the
-- services row for the duration also serializes concurrent applies for the
-- same seva, so this doesn't just fix visibility, it closes the
-- count-then-insert race at the capacity boundary too. Capacity is still a
-- soft cap in the sense that an admin can approve a pending row past it
-- (see service_volunteers_update / the approvals screen) — it's just
-- reliably detected now.
create function apply_to_service(p_service_id uuid)
returns service_volunteers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type text;
  v_capacity integer;
  v_confirmed_count integer;
  v_status text := 'confirmed';
  result service_volunteers;
begin
  select type, capacity into v_type, v_capacity
  from services
  where id = p_service_id
  for update;

  if v_type is null then
    raise exception 'Service not found';
  end if;

  if v_type = 'closed' then
    raise exception 'This service is closed and no longer accepting volunteers.';
  end if;

  if v_capacity is not null then
    select count(*) into v_confirmed_count
    from service_volunteers
    where service_id = p_service_id
      and status = 'confirmed';

    if v_confirmed_count >= v_capacity then
      v_status := 'pending';
    end if;
  end if;

  insert into service_volunteers (service_id, devotee_id, status)
  values (p_service_id, auth.uid(), v_status)
  returning * into result;

  return result;
exception
  when unique_violation then
    raise exception 'You have already applied to this service.';
end;
$$;

grant execute on function apply_to_service(uuid) to authenticated;

-- =========================================================================
-- service_confirmed_count() helper
-- =========================================================================
-- Lets the seva detail screen tell a devotee upfront that a seva is
-- already full (so it can offer "Request to join" instead of "Apply")
-- before they submit — service_volunteers_select only shows a non-admin
-- their own rows, so without this the client has no way to see how many
-- *other* devotees are already confirmed. Exposes only a count, never who's
-- confirmed, so it's safe for any authenticated devotee to call.
create function service_confirmed_count(p_service_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer
  from service_volunteers
  where service_id = p_service_id
    and status = 'confirmed';
$$;

grant execute on function service_confirmed_count(uuid) to authenticated;

-- =========================================================================
-- RLS
-- =========================================================================

alter table devotees enable row level security;
alter table services enable row level security;
alter table service_volunteers enable row level security;
alter table service_comments enable row level security;
alter table classes enable row level security;
alter table yatras enable row level security;
alter table notifications enable row level security;
alter table notification_comments enable row level security;
alter table admin_messages enable row level security;
alter table darshans enable row level security;
alter table darshan_favorites enable row level security;
alter table device_push_tokens enable row level security;

-- devotees: every authenticated devotee can read the directory; a devotee
-- can only edit their own row; admin bypasses both.
create policy devotees_select on devotees
  for select using (is_admin() or auth.uid() is not null);

create policy devotees_insert on devotees
  for insert with check (is_admin() or id = auth.uid());

create policy devotees_update on devotees
  for update using (is_admin() or id = auth.uid());

create policy devotees_delete on devotees
  for delete using (is_admin());

-- services: readable by any authenticated devotee; admin-only writes.
create policy services_select on services
  for select using (auth.uid() is not null);

create policy services_insert on services
  for insert with check (is_admin());

create policy services_update on services
  for update using (is_admin());

create policy services_delete on services
  for delete using (is_admin());

-- service_volunteers: a devotee can see/apply for themselves; admin sees and
-- can change any row to any status, always. Capacity is enforced client-side
-- only (soft warning), never at the RLS layer.
create policy service_volunteers_select on service_volunteers
  for select using (is_admin() or devotee_id = auth.uid());

create policy service_volunteers_insert on service_volunteers
  for insert with check (is_admin() or devotee_id = auth.uid());

create policy service_volunteers_update on service_volunteers
  for update using (is_admin());

create policy service_volunteers_delete on service_volunteers
  for delete using (is_admin());

-- service_comments: append-only, enrollment-gated. A devotee may read/insert
-- only if they have a service_volunteers row (any status) for that service.
-- No update policy at all. Delete restricted to admin only.
create policy service_comments_select on service_comments
  for select using (
    is_admin()
    or exists (
      select 1 from service_volunteers sv
      where sv.service_id = service_comments.service_id
        and sv.devotee_id = auth.uid()
    )
  );

create policy service_comments_insert on service_comments
  for insert with check (
    is_admin()
    or (
      devotee_id = auth.uid()
      and exists (
        select 1 from service_volunteers sv
        where sv.service_id = service_comments.service_id
          and sv.devotee_id = auth.uid()
      )
    )
  );

create policy service_comments_delete on service_comments
  for delete using (is_admin());

-- classes: readable by any authenticated devotee; admin-only writes.
create policy classes_select on classes
  for select using (auth.uid() is not null);

create policy classes_insert on classes
  for insert with check (is_admin());

create policy classes_update on classes
  for update using (is_admin());

create policy classes_delete on classes
  for delete using (is_admin());

-- yatras: readable by any authenticated devotee; admin-only writes.
create policy yatras_select on yatras
  for select using (auth.uid() is not null);

create policy yatras_insert on yatras
  for insert with check (is_admin());

create policy yatras_update on yatras
  for update using (is_admin());

create policy yatras_delete on yatras
  for delete using (is_admin());

-- audio_folders / audio_tracks: readable by any authenticated devotee;
-- admin-only writes — same shape as classes above.
create policy audio_folders_select on audio_folders
  for select using (auth.uid() is not null);

create policy audio_folders_insert on audio_folders
  for insert with check (is_admin());

create policy audio_folders_update on audio_folders
  for update using (is_admin());

create policy audio_folders_delete on audio_folders
  for delete using (is_admin());

create policy audio_tracks_select on audio_tracks
  for select using (auth.uid() is not null);

create policy audio_tracks_insert on audio_tracks
  for insert with check (is_admin());

create policy audio_tracks_update on audio_tracks
  for update using (is_admin());

create policy audio_tracks_delete on audio_tracks
  for delete using (is_admin());

-- darshans: is_admin() sees everything; a devotee also sees their own
-- unpublished submissions (created_by = auth.uid()); everyone else —
-- including anon, deliberately — sees only published rows.
create policy darshans_select on darshans
  for select using (is_admin() or is_published = true or created_by = auth.uid());

-- Any signed-in devotee can add a darshan — created_by must be their own
-- id, so nobody can submit under someone else's name.
create policy darshans_insert on darshans
  for insert with check (auth.uid() is not null and created_by = auth.uid());

-- A devotee can only edit/remove their OWN submission, and only while
-- still unpublished — once admin publishes it, only admin can touch it.
create policy darshans_update on darshans
  for update using (is_admin() or (created_by = auth.uid() and is_published = false));

create policy darshans_delete on darshans
  for delete using (is_admin() or (created_by = auth.uid() and is_published = false));

-- darshan_favorites: a devotee only ever sees/writes their own favorites.
create policy darshan_favorites_select on darshan_favorites
  for select using (devotee_id = auth.uid());

create policy darshan_favorites_insert on darshan_favorites
  for insert with check (devotee_id = auth.uid());

create policy darshan_favorites_delete on darshan_favorites
  for delete using (devotee_id = auth.uid());

-- device_push_tokens: a devotee manages only their own device rows.
create policy device_push_tokens_select on device_push_tokens
  for select using (devotee_id = auth.uid());

create policy device_push_tokens_insert on device_push_tokens
  for insert with check (devotee_id = auth.uid());

create policy device_push_tokens_update on device_push_tokens
  for update using (devotee_id = auth.uid());

create policy device_push_tokens_delete on device_push_tokens
  for delete using (devotee_id = auth.uid());

-- notifications: admin-only write. Read: broadcasts (recipient_devotee_id
-- null) are visible to everyone; targeted ones (personal deadline
-- reminders) are visible only to their recipient and admins.
create policy notifications_select on notifications
  for select using (
    is_admin()
    or recipient_devotee_id is null
    or recipient_devotee_id = auth.uid()
  );

create policy notifications_insert on notifications
  for insert with check (is_admin());

create policy notifications_update on notifications
  for update using (is_admin());

create policy notifications_delete on notifications
  for delete using (is_admin());

-- notification_comments: open Q&A channel, any authenticated devotee (not
-- enrollment-gated). No update policy. Delete restricted to admin only.
create policy notification_comments_select on notification_comments
  for select using (auth.uid() is not null);

create policy notification_comments_insert on notification_comments
  for insert with check (is_admin() or devotee_id = auth.uid());

create policy notification_comments_delete on notification_comments
  for delete using (is_admin());

-- admin_messages: a devotee sees/sends only into their own thread; any
-- admin sees/sends into any devotee's thread (shared "admin team" inbox).
-- No update or delete — messages are permanent, same append-only spirit as
-- the comment tables.
create policy admin_messages_select on admin_messages
  for select using (is_admin() or devotee_id = auth.uid());

create policy admin_messages_insert on admin_messages
  for insert with check (
    sender_id = auth.uid()
    and (is_admin() or devotee_id = auth.uid())
  );

-- =========================================================================
-- Indexes
-- =========================================================================

create index service_volunteers_service_id_idx on service_volunteers (service_id);
create index service_volunteers_devotee_id_idx on service_volunteers (devotee_id);
create index service_comments_service_id_idx on service_comments (service_id);
create index service_comments_parent_comment_id_idx on service_comments (parent_comment_id);
create index notification_comments_notification_id_idx on notification_comments (notification_id);
create index notification_comments_parent_comment_id_idx on notification_comments (parent_comment_id);
create index notifications_send_at_idx on notifications (send_at);
create index notifications_recipient_devotee_id_idx on notifications (recipient_devotee_id);
create index admin_messages_devotee_id_idx on admin_messages (devotee_id);
create index service_volunteers_reminder_lookup_idx
  on service_volunteers (service_id)
  where completed_at is null and status = 'confirmed';
create index audio_tracks_folder_id_idx on audio_tracks (folder_id);
create index darshans_date_slot_idx on darshans (darshan_date desc, slot);
create index device_push_tokens_devotee_id_idx on device_push_tokens (devotee_id);

-- =========================================================================
-- Storage: avatars bucket
-- =========================================================================
-- Public read (avatars are shown throughout the app to other devotees);
-- a devotee may only write to their own folder, keyed by their own uid —
-- object path convention is "{devotee_id}/avatar.jpg".

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

create policy avatars_public_read on storage.objects
  for select using (bucket_id = 'avatars');

create policy avatars_owner_insert on storage.objects
  for insert with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy avatars_owner_update on storage.objects
  for update using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy avatars_owner_delete on storage.objects
  for delete using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- =========================================================================
-- Storage: audio bucket
-- =========================================================================
-- Public read, same reasoning as avatars (simple URL streaming, no signed
-- URLs). Unlike avatars, writes are admin-only rather than per-owner —
-- this is shared library content someone uploads for everyone, not a
-- devotee's own profile picture.

insert into storage.buckets (id, name, public)
values ('audio', 'audio', true)
on conflict (id) do nothing;

create policy audio_public_read on storage.objects
  for select using (bucket_id = 'audio');

create policy audio_admin_insert on storage.objects
  for insert with check (bucket_id = 'audio' and is_admin());

create policy audio_admin_update on storage.objects
  for update using (bucket_id = 'audio' and is_admin());

create policy audio_admin_delete on storage.objects
  for delete using (bucket_id = 'audio' and is_admin());

-- =========================================================================
-- Storage: darshan-images bucket
-- =========================================================================
-- Public read (anon browses Darshan same as everyone). Writes are
-- owner-scoped by path, not admin-only — same shape as "avatars", not
-- "audio": any devotee can add a darshan, at path
-- "{devotee_id}/{date}/{slot}-{stamp}.jpg" (see useCreateDarshan in
-- packages/api/src/queries/darshan.ts), and the policy checks that leading
-- folder segment against auth.uid().

insert into storage.buckets (id, name, public)
values ('darshan-images', 'darshan-images', true)
on conflict (id) do nothing;

create policy darshan_images_public_read on storage.objects
  for select using (bucket_id = 'darshan-images');

create policy darshan_images_owner_insert on storage.objects
  for insert with check (
    bucket_id = 'darshan-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy darshan_images_owner_or_admin_update on storage.objects
  for update using (
    bucket_id = 'darshan-images'
    and (is_admin() or (storage.foldername(name))[1] = auth.uid()::text)
  );

create policy darshan_images_owner_or_admin_delete on storage.objects
  for delete using (
    bucket_id = 'darshan-images'
    and (is_admin() or (storage.foldername(name))[1] = auth.uid()::text)
  );
