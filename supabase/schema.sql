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
  -- Which tab of the Classes screen this belongs to. YouTube has no
  -- "audio upload", so both come from the same channel and are told apart
  -- by title (see youtube_sync_state.audio_title_pattern).
  kind text not null default 'video' check (kind in ('video', 'audio')),
  -- 'manual' = an admin pasted the video ID into the Add class form;
  -- 'youtube' = the sync function picked it up from the channel.
  source text not null default 'manual' check (source in ('manual', 'youtube')),
  -- When YouTube published it, not when we synced it — ordering on
  -- created_at would bunch a whole sync run together at one timestamp.
  youtube_published_at timestamptz,
  created_at timestamptz not null default now()
);

-- One class per video, so a re-run of the sync (or two overlapping runs)
-- can never duplicate a class. The sync upserts against this.
create unique index classes_youtube_id_key on classes (youtube_id);

-- Config + bookmark for the YouTube sync (supabase/functions/
-- sync-youtube-classes). Single-row: the primary key and the check
-- together admit only `true`, so a second row is impossible.
create table youtube_sync_state (
  id boolean primary key default true check (id),
  -- Channel ID ("UC...") or handle ("@name"). Null = not configured, and
  -- the sync function exits without doing anything.
  channel_id text,
  -- Case-insensitive regex on the video title; a match makes it an audio
  -- class. A column rather than a constant so the rule changes without a
  -- code deploy.
  audio_title_pattern text not null default '(kirtan|bhajan|audio only|audio-only)',
  -- [[pattern, tag], ...], first match wins, supplies the filter chip.
  tag_rules jsonb not null default
    '[["^\\s*SB\\b","Srimad Bhagavatam"],
      ["^\\s*BG\\b","Bhagavad Gita"],
      ["^\\s*CC\\b","Caitanya Caritamrta"],
      ["\\bkirtan\\b","Kirtan"]]'::jsonb,
  -- Uploads older than this are ignored, so enabling the sync does not
  -- import the entire back catalogue.
  sync_since timestamptz not null default now(),
  -- Surfaced on the admin Classes screen so a silently broken sync (bad
  -- key, exhausted quota, renamed channel) is visible in the app.
  last_run_at timestamptz,
  last_success_at timestamptz,
  last_error text,
  last_inserted_count integer not null default 0,
  updated_at timestamptz not null default now()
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

revoke execute on function mark_service_volunteer_completed(uuid) from public, anon;
grant execute on function mark_service_volunteer_completed(uuid) to authenticated;

-- =========================================================================
-- set_devotee_admin() helper
-- =========================================================================
-- `is_admin` is not a client-writable column (see the grants under the
-- devotees policies), so this is the only way to change admin standing from
-- the app — the admin-side counterpart to
-- mark_service_volunteer_completed(). Security definer for the write, with
-- an explicit is_admin() gate as the authority check: the function bypasses
-- RLS, so that gate is the whole protection. Refuses to demote the last
-- remaining admin, which would lock every admin-only screen — and this
-- function — out of the project.

create function set_devotee_admin(p_devotee_id uuid, p_is_admin boolean)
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
-- my_devotee_profile() helper
-- =========================================================================
-- The caller's own devotees row, in full. The column grant on devotees
-- withholds email/mobile/age from a normal session for every row including
-- its own, so this is how the profile screen and useProfile() get them.
-- Definer-rights, hard-filtered to auth.uid(): it cannot return anyone
-- else's row however it is called. Returns no row (not an error) when the
-- signed-in user has no devotees row yet — that is the signal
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
-- admin_devotee_directory() helper
-- =========================================================================
-- The directory with contact details, for admins — the admin standing
-- principle applied to a column grant, which cannot itself check who is
-- asking. Definer-rights bypasses both RLS and the column grants, so the
-- is_admin() check is the whole protection.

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

revoke execute on function apply_to_service(uuid) from public, anon;
grant execute on function apply_to_service(uuid) to authenticated;

-- =========================================================================
-- service_confirmed_count() helper
-- =========================================================================
-- Lets the seva detail screen tell a devotee upfront that a seva is
-- already full (so it can offer "Request to join" instead of "Apply")
-- before they submit — service_volunteers_select only shows a non-admin
-- their own rows, so without this the client has no way to see how many
-- *other* devotees are already confirmed. Exposes only a count, never who's
-- confirmed, so it's safe for any authenticated devotee to call. Not safe
-- for anon, though: Postgres hands EXECUTE to PUBLIC on every new function,
-- so the revoke below is what actually keeps seva headcounts off the
-- unauthenticated API.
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

revoke execute on function service_confirmed_count(uuid) from public, anon;
grant execute on function service_confirmed_count(uuid) to authenticated;

-- =========================================================================
-- RLS
-- =========================================================================

alter table devotees enable row level security;
alter table services enable row level security;
alter table service_volunteers enable row level security;
alter table service_comments enable row level security;
alter table classes enable row level security;
alter table youtube_sync_state enable row level security;
alter table yatras enable row level security;
alter table notifications enable row level security;
alter table notification_comments enable row level security;
alter table admin_messages enable row level security;

-- devotees: every authenticated devotee can see every devotee *row* — names,
-- photos and admin badges are needed all over the app (comment authors,
-- approval rows, message threads) — but not every *column*: contact details
-- are withheld at the grant level below, because RLS has no column
-- dimension. A devotee can only edit their own row; admin bypasses both.
--
-- The WITH CHECK clauses are load-bearing: without one, Postgres reuses
-- USING as the check expression, and "this is my own row" stays true when
-- the only change is `is_admin` flipping to true — i.e. any devotee could
-- promote themselves. A non-admin may write their own row only while
-- leaving `is_admin` false (already its value for them); changing admin
-- standing goes through set_devotee_admin() instead.
create policy devotees_select on devotees
  for select using (is_admin() or auth.uid() is not null);

create policy devotees_insert on devotees
  for insert with check (
    is_admin()
    or (id = auth.uid() and is_admin = false)
  );

create policy devotees_update on devotees
  for update using (is_admin() or id = auth.uid())
  with check (
    is_admin()
    or (id = auth.uid() and is_admin = false)
  );

create policy devotees_delete on devotees
  for delete using (is_admin());

-- Second layer under the policies above, independent of RLS: `is_admin` is
-- not a client-writable column at all. Postgres cannot subtract one column
-- from a table-wide grant, so Supabase's default table-wide INSERT/UPDATE
-- is revoked and re-granted column by column, minus `is_admin`. anon is
-- revoked outright — RLS already rejected it (auth.uid() is null).
--
-- SELECT is column-scoped for the same reason, one step further: email,
-- mobile, age and appsheet_id are personal data and a normal session cannot
-- read them off this table at all, for anyone — including itself. Own-row
-- detail comes from my_devotee_profile(), the admin view of the directory
-- from admin_devotee_directory(), and everything about *other* devotees
-- from the devotee_directory view below.
--
-- MAINTENANCE: a new devotees column has to be added to these lists, or it
-- is invisible and read-only for clients — and if it holds personal data,
-- deliberately leave it out of the select list.
revoke select, insert, update on devotees from anon, authenticated;

grant select (id, name, gender, avatar_url, is_admin, created_at)
  on devotees to authenticated;

grant insert (id, name, email, mobile, appsheet_id, gender, age, avatar_url, created_at),
      update (id, name, email, mobile, appsheet_id, gender, age, avatar_url, created_at)
  on devotees to authenticated;

-- What one devotee sees of another. security_invoker = on, so the caller's
-- own RLS and column privileges still apply — this view is a convenience,
-- not a way around either. Keeping it explicit (rather than `select *`)
-- also means a column added to devotees later stays out of the directory
-- until someone puts it here on purpose.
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
-- can change any row to any status, always.
--
-- A devotee's own insert is pinned to 'pending': capacity and the
-- closed-seva rule live in apply_to_service(), and that function is only
-- the *sanctioned* path, not the only reachable one — without the status
-- restriction a devotee could hand-write a 'confirmed' row and skip both
-- checks. Going around the RPC now lands them in the approvals queue
-- instead. apply_to_service() is security definer, so it is unaffected by
-- this policy and still writes 'confirmed' when there is room.
create policy service_volunteers_select on service_volunteers
  for select using (is_admin() or devotee_id = auth.uid());

create policy service_volunteers_insert on service_volunteers
  for insert with check (
    is_admin()
    or (devotee_id = auth.uid() and status = 'pending')
  );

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

-- youtube_sync_state: readable by any signed-in devotee (the Classes
-- screen shows when the sync last ran; the YouTube API key is not here,
-- it lives in the edge function's environment). Only an admin can
-- retarget the channel or change the video/audio split rule. No insert or
-- delete policy — the single row is created by the migration and is not
-- meant to be replaced from the client. The sync function writes as the
-- service role, which bypasses all of this.
create policy youtube_sync_state_select on youtube_sync_state
  for select using (auth.uid() is not null);

create policy youtube_sync_state_update on youtube_sync_state
  for update using (is_admin()) with check (is_admin());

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
create index classes_kind_published_idx
  on classes (kind, youtube_published_at desc nulls last);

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
