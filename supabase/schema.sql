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
  -- Same, for a new class arriving on the channel (sync-youtube sends it).
  class_notifications_enabled boolean not null default true,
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

-- Daily Seva Schedule. Deliberately separate from services/service_volunteers
-- above: a `service` is an open-ended opportunity a devotee applies to (and
-- an admin may later approve), while a `daily_seva` is a slot on a specific
-- calendar day that is either free or taken the instant it's tapped.
create table daily_sevas (
  id uuid primary key default gen_random_uuid(),
  -- A calendar day, not a moment — the same seva recurring tomorrow is its
  -- own row, so cancelling Tuesday never touches Wednesday.
  seva_date date not null,
  shift text not null check (shift in ('morning', 'midday', 'evening')),
  title text not null,
  category text not null check (
    category in ('altar', 'kitchen_prep', 'kitchen_cleaning', 'maintenance')
  ),
  -- The line printed under the title on the card. Usually the category's own
  -- label ("Kitchen Prep"), but sometimes a narrower one the fixed category
  -- list can't express — "Next Day Prep", "Night Closure". Null falls back to
  -- the category label in the UI.
  subcategory text,
  start_time time not null,
  end_time time not null,
  capacity integer not null check (capacity > 0),
  eligibility text not null default 'open_to_all' check (
    eligibility in ('open_to_all', 'experienced_only', 'pujari_approval')
  ),
  -- Devotees who signed up at the temple desk rather than in the app. They
  -- occupy real slots, so they count toward capacity, but they have no
  -- devotees row to hang a booking off.
  offline_booked integer not null default 0 check (offline_booked >= 0),
  -- Drives the "URGENT NEED" tag. Not derived from the fill ratio on
  -- purpose: which sevas are urgent is a temple-side judgement (this one
  -- can't run short-staffed) that no threshold on slots reproduces.
  is_urgent boolean not null default false,
  created_by uuid references devotees (id) on delete set null,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);

create table daily_seva_bookings (
  id uuid primary key default gen_random_uuid(),
  seva_id uuid not null references daily_sevas (id) on delete cascade,
  devotee_id uuid not null references devotees (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- One devotee, one slot. book_daily_seva() relies on this to close the
  -- double-tap race rather than checking first.
  unique (seva_id, devotee_id)
);

-- A Video-tab section ("Chapter 1", "Canto 1"), grouped under a category
-- ("Bhagavad Gita", "Bhagavatam"). Its own table rather than a free-text
-- label on each class, so a section can be renamed, reordered, deleted, and
-- — the part that matters most — pointed at a YouTube playlist whose items
-- the sync files into it automatically.
create table class_sections (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  -- Slug from CLASS_CATEGORIES in packages/api/src/types.ts. Plain text with
  -- no check constraint on purpose: adding a category later is a one-line
  -- app change, not a migration.
  category text not null default 'other',
  -- Sort order within its category; ties fall back to name.
  position integer not null default 0,
  -- Set when this section mirrors a YouTube playlist. The sync-youtube
  -- function looks its sections up by this id, so renaming the section in
  -- the app never breaks the mapping.
  youtube_playlist_id text,
  -- Who made this section. 'youtube' means the sync discovered the playlist
  -- on the channel and created the section for it; 'manual' means an admin
  -- typed it. Only a 'youtube' section is ever renamed by the sync, and
  -- only while updated_at still equals created_at — an admin's rename wins
  -- over the playlist's title from then on.
  source text not null default 'manual' check (source in ('manual', 'youtube')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table classes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  -- Category slug, mirroring the section's when one is set. Null = not
  -- filed yet: a synced upload that isn't in any mapped playlist.
  category text,
  section_id uuid references class_sections (id) on delete set null,
  -- Manual sort order within the section; equal values fall back to
  -- created_at desc, which is what keeps a synced section newest-first
  -- without an admin touching anything.
  position integer not null default 0,
  youtube_id text not null,
  -- 'manual' = an admin pasted the link; 'youtube' = the sync-youtube edge
  -- function pulled it off the channel. The sync never touches manual rows.
  source text not null default 'manual' check (source in ('manual', 'youtube')),
  -- Deleting a synced row can't be a real delete — the video is still on
  -- the channel, so the next sync would insert it straight back. Admin
  -- "Delete" on a synced class sets this instead, and the sync skips every
  -- youtube_id it has already seen, hidden ones included.
  hidden boolean not null default false,
  -- Which admin added it. Null on YouTube-synced rows (the edge function
  -- runs as the service role, not a devotee) and on anything predating this
  -- column. Record-keeping only — every write is admin-only either way.
  created_by uuid references devotees (id) on delete set null,
  -- For synced rows this is set to the video's YouTube publish time, not
  -- the insert time, so "order by created_at desc" lists synced and manual
  -- classes together in true chronological order.
  created_at timestamptz not null default now(),
  -- Doubles as an "edited by a human" marker for the sync: synced rows are
  -- inserted with updated_at equal to created_at, and both app mutations
  -- stamp it with now(), so the sync mirrors a title renamed on YouTube
  -- only while the two still match — an admin's wording is never reverted.
  -- Nothing stamps this automatically: there is no trigger on this table,
  -- and the metadata refresh below deliberately leaves it alone, because a
  -- view_count write on every run would otherwise mark every synced row
  -- "human-edited" and freeze its title forever.
  updated_at timestamptz not null default now(),

  -- ---- videos.list metadata, refreshed on every sync ----------------
  description text not null default '',
  -- Null on all three means "predates the metadata sync", which a default
  -- would make indistinguishable from a genuine zero.
  duration_s int,
  thumb_url text,
  view_count bigint not null default 0,
  published_at timestamptz,
  -- duration_s <= 60. Flagged, not hidden: listings filter on this, while
  -- `hidden` keeps its one meaning, "an admin deleted this".
  is_short boolean not null default false,
  -- Whether the "new class" push has gone out for this row. Backdated to
  -- true for every row that predates the column, so shipping push never
  -- fans out the channel's entire history.
  notified boolean not null default false,
  -- [{t: seconds, label: text}], parsed from the description by the sync on
  -- every run. chapters_manual is an admin's override, authored in the app;
  -- null (not []) means "nobody has overridden this", and the client
  -- resolves coalesce(chapters_manual, chapters_auto).
  chapters_auto jsonb not null default '[]',
  chapters_manual jsonb,
  -- Set when the sync stops finding this video on the channel. A third
  -- state, never `hidden`: an admin's delete and an upstream deletion are
  -- different facts, and the app has to be able to tell them apart. Cleared
  -- again if the video comes back (unlisted → public, say).
  removed_at timestamptz,
  -- Title outranks description. Generated, so it can never drift.
  search_tsv tsvector generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'B')
  ) stored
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
  source text not null default 'manual' check (source in ('manual', 'youtube')),
  -- Set only on the folder mirroring the designated YouTube audio playlist.
  -- The sync finds "its" folder by this id, so renaming the folder in the
  -- app doesn't break the link.
  youtube_playlist_id text,
  created_at timestamptz not null default now()
);

create table audio_tracks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  -- Ungrouped ("Add audio" with no folder chosen) is folder_id null, not a
  -- special sentinel row — deleting a folder ungroups its tracks rather
  -- than deleting them (on delete set null, not cascade).
  folder_id uuid references audio_folders (id) on delete set null,
  -- Exactly one of these two is set, enforced by the check below: an
  -- uploaded file lives in the "audio" bucket, a synced item streams from
  -- YouTube and has no file of its own.
  storage_path text,
  youtube_id text,
  source text not null default 'manual' check (source in ('manual', 'youtube')),
  -- Same soft-delete reasoning as classes.hidden above.
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  constraint audio_tracks_playable_check check (
    (source = 'manual' and storage_path is not null and youtube_id is null)
    or (source = 'youtube' and youtube_id is not null and storage_path is null)
  )
);

-- Single-row bookkeeping for the sync-youtube edge function: caches the
-- channel's uploads playlist id (saves a quota unit per run) and records
-- last_run_at, which is what lets the app kick off a sync when someone
-- opens Classes without hammering the YouTube API — the function returns
-- early when the previous run was recent.
create table youtube_sync_state (
  id integer primary key default 1 check (id = 1),
  uploads_playlist_id text,
  last_run_at timestamptz,
  last_success_at timestamptz,
  last_status text,
  last_error text,
  videos_added integer not null default 0,
  audio_added integer not null default 0
);

insert into youtube_sync_state (id) values (1) on conflict (id) do nothing;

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
  -- Path within the "darshan-images" storage bucket, not a full URL. Null on
  -- rows uploaded after the Google Drive switch — those carry drive_file_id
  -- instead. The two backends coexist; darshans_has_storage below requires
  -- one of them.
  image_path text,
  thumb_path text,
  -- Google Drive file ids. The bytes live in the temple's Drive under the
  -- configured "Darshan Photos" folder; the app reaches them through the
  -- darshan-image edge function, never a public Drive link.
  drive_file_id text,
  drive_thumb_file_id text,
  -- The year/month folder the file was filed into — see drive_folders.
  drive_folder_id text,
  width int,
  height int,
  -- Whoever added this. Null means the uploader's account was later
  -- deleted; the darshan itself outlives that.
  created_by uuid references devotees (id) on delete set null,
  -- Visible to nobody but the uploader and admins until this is true —
  -- every submission is reviewed before it's public, admin-added or not.
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  unique (darshan_date, slot),
  -- Exactly one storage backend per row: bucket path or Drive file.
  constraint darshans_has_storage check (image_path is not null or drive_file_id is not null)
);

-- =========================================================================
-- Google Drive bookkeeping (backend-only tables)
-- =========================================================================
-- Both have RLS enabled and no policies at all: no client can touch them.
-- The darshan-drive-* edge functions use the service role, which bypasses RLS.

-- Year/month folder ids under the configured "Darshan Photos" root. Without
-- this cache every upload would re-ask Drive whether "2026/August" exists,
-- and two uploads racing on the 1st of a month could each create their own.
-- The unique path is what makes that race converge on one folder.
create table drive_folders (
  id uuid primary key default gen_random_uuid(),
  path text not null unique,
  drive_folder_id text not null,
  created_at timestamptz not null default now()
);

-- Drive files whose delete failed after their darshans row was already
-- removed (see supabase/functions/darshan-drive-delete). Recorded rather than
-- retried inline, so the leftover is recoverable instead of lost.
create table drive_orphans (
  id uuid primary key default gen_random_uuid(),
  drive_file_id text not null,
  darshan_id uuid,
  created_at timestamptz not null default now(),
  cleaned_at timestamptz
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
-- daily_sevas_for_date() — the schedule screen's single read
-- =========================================================================
-- security definer for the same reason as service_confirmed_count(): a
-- devotee can only see their own booking rows, so counting occupied slots
-- client-side would always undercount. This exposes the count and "did I
-- book this?", never who else booked.

create function daily_sevas_for_date(p_date date)
returns table (
  id uuid,
  seva_date date,
  shift text,
  title text,
  category text,
  subcategory text,
  start_time time,
  end_time time,
  capacity integer,
  eligibility text,
  is_urgent boolean,
  created_by uuid,
  created_at timestamptz,
  slots_booked integer,
  is_booked_by_me boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select
    s.id,
    s.seva_date,
    s.shift,
    s.title,
    s.category,
    s.subcategory,
    s.start_time,
    s.end_time,
    s.capacity,
    s.eligibility,
    s.is_urgent,
    s.created_by,
    s.created_at,
    (s.offline_booked + (
      select count(*) from daily_seva_bookings b where b.seva_id = s.id
    ))::integer,
    exists (
      select 1 from daily_seva_bookings b
      where b.seva_id = s.id and b.devotee_id = auth.uid()
    )
  from daily_sevas s
  where s.seva_date = p_date
    and auth.uid() is not null
  order by
    case s.shift when 'morning' then 1 when 'midday' then 2 else 3 end,
    s.start_time,
    s.created_at;
$$;

revoke execute on function daily_sevas_for_date(date) from public, anon;
grant execute on function daily_sevas_for_date(date) to authenticated;

-- =========================================================================
-- my_daily_seva_bookings() — the My Bookings tab
-- =========================================================================
-- Same row shape as above plus the booking's own id, so the tab renders
-- identical cards and cancels by booking id. Past days drop off on their
-- own: a booking for a day that's gone isn't a reservation any more.

create function my_daily_seva_bookings()
returns table (
  id uuid,
  seva_date date,
  shift text,
  title text,
  category text,
  subcategory text,
  start_time time,
  end_time time,
  capacity integer,
  eligibility text,
  is_urgent boolean,
  created_by uuid,
  created_at timestamptz,
  slots_booked integer,
  is_booked_by_me boolean,
  booking_id uuid,
  booked_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    s.id,
    s.seva_date,
    s.shift,
    s.title,
    s.category,
    s.subcategory,
    s.start_time,
    s.end_time,
    s.capacity,
    s.eligibility,
    s.is_urgent,
    s.created_by,
    s.created_at,
    (s.offline_booked + (
      select count(*) from daily_seva_bookings b2 where b2.seva_id = s.id
    ))::integer,
    true,
    b.id,
    b.created_at
  from daily_seva_bookings b
  join daily_sevas s on s.id = b.seva_id
  where b.devotee_id = auth.uid()
    and auth.uid() is not null
    and s.seva_date >= current_date
  order by s.seva_date, s.start_time;
$$;

revoke execute on function my_daily_seva_bookings() from public, anon;
grant execute on function my_daily_seva_bookings() to authenticated;

-- =========================================================================
-- book_daily_seva() — the one write path for a booking
-- =========================================================================
-- Locking the seva row for the duration serializes concurrent books for the
-- same slot, so the count-then-insert can't overshoot capacity when two
-- devotees tap at once. Unlike services.capacity (a soft cap that spills
-- into a pending queue), this one is hard: a daily slot either has room or
-- it doesn't. Cancelling needs no counterpart function — the delete policy
-- already scopes a devotee to their own booking row.

create function book_daily_seva(p_seva_id uuid)
returns daily_seva_bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_capacity integer;
  v_offline integer;
  v_date date;
  v_booked integer;
  result daily_seva_bookings;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to book a seva.';
  end if;

  select capacity, offline_booked, seva_date
    into v_capacity, v_offline, v_date
  from daily_sevas
  where id = p_seva_id
  for update;

  if v_capacity is null then
    raise exception 'Seva not found';
  end if;

  if v_date < current_date then
    raise exception 'That seva has already passed.';
  end if;

  select v_offline + count(*) into v_booked
  from daily_seva_bookings
  where seva_id = p_seva_id;

  if v_booked >= v_capacity then
    raise exception 'This seva is already fully booked.';
  end if;

  insert into daily_seva_bookings (seva_id, devotee_id)
  values (p_seva_id, auth.uid())
  returning * into result;

  return result;
exception
  when unique_violation then
    raise exception 'You have already booked this seva.';
end;
$$;

revoke execute on function book_daily_seva(uuid) from public, anon;
grant execute on function book_daily_seva(uuid) to authenticated;

-- One round trip for the whole Video landing screen: how many videos each
-- section holds and the newest one's id, for the section's thumbnail. The
-- alternative — fetching every class row and counting client-side — is what
-- stops scaling once the channel holds thousands of videos.
--
-- Invoker rights (no `security definer`), so the classes RLS policy still
-- decides what a caller can count. The `section_id is null` row is the
-- "Unsorted" bucket the app lists last.
create or replace function class_section_overview()
returns table (
  section_id uuid,
  video_count bigint,
  latest_youtube_id text,
  latest_created_at timestamptz
)
language sql
stable
as $$
  select
    c.section_id,
    count(*) as video_count,
    (array_agg(c.youtube_id order by c.created_at desc))[1] as latest_youtube_id,
    max(c.created_at) as latest_created_at
  from classes c
  where c.hidden = false
    -- Shorts are excluded here as well as from the listings themselves, so
    -- a section's count matches what opening it actually shows.
    and c.is_short = false
    and c.removed_at is null
  group by c.section_id;
$$;

-- Global search across the Video section: title and description, every
-- section and Unsorted at once, Shorts and admin-deleted rows excluded.
--
-- A function rather than a client-side .textSearch() call, so the ranking
-- expression lives in one place. Invoker rights, so classes RLS still
-- decides what a caller may see. The coalesce(nullif(q, ''), 'a') keeps
-- ts_rank valid for the empty query, where created_at is what orders.
create or replace function search_classes(q text)
returns setof classes
language sql
stable
as $$
  select * from classes
  where hidden = false
    and is_short = false
    and removed_at is null
    and (q = '' or search_tsv @@ websearch_to_tsquery('english', q))
  order by ts_rank(search_tsv, websearch_to_tsquery('english', coalesce(nullif(q, ''), 'a'))) desc,
           created_at desc
  limit 50;
$$;

-- =========================================================================
-- RLS
-- =========================================================================

alter table devotees enable row level security;
alter table services enable row level security;
alter table service_volunteers enable row level security;
alter table service_comments enable row level security;
alter table daily_sevas enable row level security;
alter table daily_seva_bookings enable row level security;
alter table classes enable row level security;
alter table class_sections enable row level security;
alter table yatras enable row level security;
alter table notifications enable row level security;
alter table notification_comments enable row level security;
alter table admin_messages enable row level security;
alter table darshans enable row level security;
alter table darshan_favorites enable row level security;
-- Deliberately policy-less: see the note on their definitions above.
alter table drive_folders enable row level security;
alter table drive_orphans enable row level security;
alter table device_push_tokens enable row level security;
alter table youtube_sync_state enable row level security;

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

-- daily_sevas: the schedule is readable by every signed-in devotee; only
-- admins author it, and only admins delete it — at any time, booked or not
-- (the delete cascades the bookings away with it).
create policy daily_sevas_select on daily_sevas
  for select using (auth.uid() is not null);

create policy daily_sevas_insert on daily_sevas
  for insert with check (is_admin());

create policy daily_sevas_update on daily_sevas
  for update using (is_admin());

create policy daily_sevas_delete on daily_sevas
  for delete using (is_admin());

-- daily_seva_bookings: a devotee sees and cancels only their own. Anyone
-- else's are invisible, which is exactly why slot counts come from
-- daily_sevas_for_date() rather than a client-side count.
create policy daily_seva_bookings_select on daily_seva_bookings
  for select using (is_admin() or devotee_id = auth.uid());

create policy daily_seva_bookings_insert on daily_seva_bookings
  for insert with check (is_admin() or devotee_id = auth.uid());

create policy daily_seva_bookings_update on daily_seva_bookings
  for update using (is_admin());

create policy daily_seva_bookings_delete on daily_seva_bookings
  for delete using (is_admin() or devotee_id = auth.uid());

-- classes / class_sections: readable by any authenticated devotee,
-- admin-only writes — the same shape as audio_folders/audio_tracks below.
-- `created_by = auth.uid()` stays on insert so each row still records which
-- admin added it (synced rows have created_by null; the edge function runs
-- as the service role and bypasses RLS entirely).
create policy classes_select on classes
  for select using (auth.uid() is not null);

create policy classes_insert on classes
  for insert with check (is_admin() and created_by = auth.uid());

create policy classes_update on classes
  for update using (is_admin());

create policy classes_delete on classes
  for delete using (is_admin());

create policy class_sections_select on class_sections
  for select using (auth.uid() is not null);

create policy class_sections_insert on class_sections
  for insert with check (is_admin());

create policy class_sections_update on class_sections
  for update using (is_admin());

create policy class_sections_delete on class_sections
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

-- youtube_sync_state: readable by any signed-in devotee (the Classes
-- screen surfaces when the last sync ran). No write policy on purpose —
-- the only writer is the sync-youtube edge function, which holds the
-- service role key and bypasses RLS.
create policy youtube_sync_state_select on youtube_sync_state
  for select using (auth.uid() is not null);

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
create index daily_sevas_date_idx on daily_sevas (seva_date);
create index daily_seva_bookings_seva_idx on daily_seva_bookings (seva_id);
create index daily_seva_bookings_devotee_idx on daily_seva_bookings (devotee_id);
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
create index classes_hidden_idx on classes (hidden);
create index classes_created_by_idx on classes (created_by);
-- Covers the Video section's only listing query: one section's videos, in
-- display order, newest first within equal positions.
create index classes_section_idx on classes (section_id, position, created_at desc);
create index classes_category_idx on classes (category);
create index class_sections_category_position_idx on class_sections (category, position, name);
-- One section per playlist, so two sections can't fight over the same
-- videos on every sync run.
create unique index class_sections_youtube_playlist_id_key
  on class_sections (youtube_playlist_id)
  where youtube_playlist_id is not null;
-- Case-insensitive: "Chapter 1" and "chapter 1" in one category are the
-- same section as far as an admin is concerned.
create unique index class_sections_category_name_key
  on class_sections (category, lower(name));
create index audio_tracks_hidden_idx on audio_tracks (hidden);
-- Partial, not plain: two manually added classes may legitimately point at
-- the same video. Only the sync's own rows must stay unique — it reads
-- existing ids and inserts the gaps, so this just guards a racing re-run.
create unique index classes_youtube_source_id_key on classes (youtube_id) where source = 'youtube';
-- Backs search_classes(). GIN over the generated search_tsv column.
create index classes_search_idx on classes using gin (search_tsv);
-- Partial: almost every row is null, and those are the ones listings want.
create index classes_removed_at_idx on classes (removed_at) where removed_at is not null;
create unique index audio_tracks_youtube_id_key on audio_tracks (youtube_id) where youtube_id is not null;
create unique index audio_folders_youtube_playlist_id_key
  on audio_folders (youtube_playlist_id)
  where youtube_playlist_id is not null;
create index darshans_date_slot_idx on darshans (darshan_date desc, slot);
create unique index darshans_drive_file_id_key on darshans (drive_file_id) where drive_file_id is not null;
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
