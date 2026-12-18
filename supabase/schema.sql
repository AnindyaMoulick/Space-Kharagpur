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
  -- Opt-in for the Darshan push notification.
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
-- Forms & Attendance module
-- =========================================================================
-- Source of truth: migrations/2026-12-12-forms-and-attendance.sql (copied
-- here verbatim so this file still describes the whole database).

-- =========================================================================
-- Roles
-- =========================================================================

alter table devotees add column if not exists role text;
alter table devotees drop constraint if exists devotees_role_check;
alter table devotees
  add constraint devotees_role_check check (role in ('scanner', 'viewer'));

comment on column devotees.role is
  'Forms & Attendance role. null = ordinary devotee. Admins are still marked by is_admin; this only adds scanner (check-in only) and viewer (summary counts only).';

-- 'admin' | 'scanner' | 'viewer' | null for the signed-in caller.
create or replace function app_role()
returns text
language sql
security definer
stable
set search_path = public
as $$
  select case
    when d.is_admin then 'admin'
    else d.role
  end
  from devotees d
  where d.id = auth.uid();
$$;
grant execute on function app_role() to authenticated;

create or replace function can_scan()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(app_role() in ('admin', 'scanner'), false);
$$;
grant execute on function can_scan() to authenticated;

create or replace function can_view_summaries()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(app_role() in ('admin', 'viewer'), false);
$$;
grant execute on function can_view_summaries() to authenticated;

-- Short random code, upper-case hex. Used for registration codes and form
-- slugs. Uniqueness is enforced by the column's unique index; callers retry.
create or replace function short_code(len integer)
returns text
language sql
volatile
as $$
  select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, len));
$$;

-- =========================================================================
-- Tables
-- =========================================================================

create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  location_type text not null default 'physical'
    check (location_type in ('physical', 'virtual', 'hybrid')),
  venue text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  capacity integer check (capacity is null or capacity > 0),
  reg_charge numeric(10, 2) not null default 0 check (reg_charge >= 0),
  status text not null default 'draft'
    check (status in ('draft', 'published', 'canceled', 'completed')),
  -- Hides test and old events from every event picker without deleting them.
  is_hidden boolean not null default false,
  created_by uuid references devotees (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint events_ends_after_starts check (ends_at > starts_at)
);

create table if not exists seva_types (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists event_seva (
  event_id uuid not null references events (id) on delete cascade,
  seva_type_id uuid not null references seva_types (id) on delete cascade,
  people_needed integer not null default 0 check (people_needed >= 0),
  primary key (event_id, seva_type_id)
);

create table if not exists forms (
  id uuid primary key default gen_random_uuid(),
  -- Short code in the public link: <web app>/f/<slug>. Short so the form
  -- QR stays small and scans easily from a poster.
  slug text not null unique default lower(short_code(8)),
  event_id uuid references events (id) on delete cascade,
  kind text not null default 'registration' check (kind in ('registration', 'feedback')),
  title text not null,
  description text,
  -- Custom questions, after the fixed fields. Each item:
  --   { "id": "q_ab12", "type": "short_text" | "long_text" | "single_choice"
  --     | "multi_choice" | "dropdown" | "number" | "date" | "rating",
  --     "label": "…", "required": true, "options": ["…"] }
  -- The fixed registration fields (name, email, phone, roll no, hall, year,
  -- position, category, prasad, seva) are real columns on registrations,
  -- so filters and duplicate checks always work, on every form.
  questions jsonb not null default '[]'::jsonb check (jsonb_typeof(questions) = 'array'),
  source_form_id uuid references forms (id) on delete set null,
  status text not null default 'open' check (status in ('open', 'closed')),
  deadline timestamptz,
  ask_seva boolean not null default true,
  ask_prasad boolean not null default true,
  created_by uuid references devotees (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists registrations (
  id uuid primary key default gen_random_uuid(),
  -- What the personal QR encodes, as "SSF:REG:<code>".
  code text not null unique,
  form_id uuid not null references forms (id) on delete cascade,
  event_id uuid references events (id) on delete cascade,
  name text not null,
  email text not null,
  phone text,
  roll_no text,
  hall text,
  year text,
  position text,
  category text,
  prasad text check (prasad in ('normal', 'phalahar')),
  seva_type_ids uuid[] not null default '{}',
  -- Every custom question's label and answer, so a response still reads
  -- correctly after the form's questions are edited.
  answers jsonb not null default '[]'::jsonb,
  status text not null default 'valid' check (status in ('valid', 'duplicate')),
  -- For a duplicate: the original registration whose QR was re-sent.
  duplicate_of uuid references registrations (id) on delete cascade,
  submitted_at timestamptz not null default now()
);

-- One valid registration per form per email, and per roll number. These
-- are what make duplicate blocking race-proof.
create unique index if not exists registrations_one_email_per_form
  on registrations (form_id, lower(email)) where status = 'valid';
create unique index if not exists registrations_one_roll_per_form
  on registrations (form_id, upper(roll_no)) where status = 'valid' and roll_no is not null;
create index if not exists registrations_event on registrations (event_id, status);

create table if not exists check_ins (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references registrations (id) on delete cascade,
  event_id uuid references events (id) on delete cascade,
  type text not null check (type in ('event', 'prasad')),
  scanned_by uuid references devotees (id) on delete set null,
  scanned_at timestamptz not null default now(),
  -- A second scan of the same type is rejected, not counted twice.
  unique (registration_id, type)
);
create index if not exists check_ins_event on check_ins (event_id, type);

create table if not exists event_volunteers (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references registrations (id) on delete cascade,
  event_id uuid references events (id) on delete cascade,
  seva_type_id uuid not null references seva_types (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'assigned')),
  created_at timestamptz not null default now(),
  unique (registration_id, seva_type_id)
);
create index if not exists event_volunteers_event on event_volunteers (event_id, seva_type_id);

create table if not exists email_log (
  id uuid primary key default gen_random_uuid(),
  to_email text not null,
  type text not null check (type in ('qr', 'invite', 'volunteer_confirmation')),
  event_id uuid references events (id) on delete set null,
  registration_id uuid references registrations (id) on delete set null,
  result text not null check (result in ('sent', 'failed', 'skipped')),
  error text,
  sent_at timestamptz not null default now()
);
create index if not exists email_log_sent_at on email_log (sent_at desc);

create table if not exists event_photos (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events (id) on delete cascade,
  storage_path text not null,
  caption text,
  uploaded_by uuid references devotees (id) on delete set null,
  uploaded_at timestamptz not null default now()
);
create index if not exists event_photos_event on event_photos (event_id, uploaded_at desc);

create table if not exists app_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references devotees (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists feedback_responses (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references forms (id) on delete cascade,
  event_id uuid references events (id) on delete set null,
  answers jsonb not null default '[]'::jsonb,
  submitted_at timestamptz not null default now()
);
create index if not exists feedback_responses_event on feedback_responses (event_id, submitted_at desc);

-- Dropdown lists shared by every form, editable by admins in the app.
insert into app_settings (key, value) values
  ('halls', '["MMM", "ABV"]'::jsonb),
  ('years', '["1", "2", "3", "4", "5"]'::jsonb),
  ('positions', '["Student", "Faculty", "Staff", "Congregation", "Family Member", "Other"]'::jsonb),
  ('categories', '["UNALLOCATED", "SPACE", "PURI"]'::jsonb),
  ('current_feedback_form_id', 'null'::jsonb)
on conflict (key) do nothing;

-- =========================================================================
-- Row level security: admin-only tables, plus narrow role exceptions
-- =========================================================================

alter table events enable row level security;
alter table seva_types enable row level security;
alter table event_seva enable row level security;
alter table forms enable row level security;
alter table registrations enable row level security;
alter table check_ins enable row level security;
alter table event_volunteers enable row level security;
alter table email_log enable row level security;
alter table event_photos enable row level security;
alter table app_settings enable row level security;
alter table feedback_responses enable row level security;

-- Events and seva types: readable by any staff role (scanners need the
-- event name on screen), written by admins.
create policy events_select on events for select using (app_role() is not null);
create policy events_write on events for all using (is_admin()) with check (is_admin());

create policy seva_types_select on seva_types for select using (app_role() is not null);
create policy seva_types_write on seva_types for all using (is_admin()) with check (is_admin());

create policy event_seva_select on event_seva for select using (app_role() is not null);
create policy event_seva_write on event_seva for all using (is_admin()) with check (is_admin());

-- Everything holding personal data or configuration: admins only. The
-- public form and the scanner reach these tables only through the
-- security-definer functions below.
create policy forms_admin on forms for all using (is_admin()) with check (is_admin());
create policy registrations_admin on registrations for all using (is_admin()) with check (is_admin());
create policy check_ins_admin on check_ins for all using (is_admin()) with check (is_admin());
create policy event_volunteers_admin on event_volunteers for all using (is_admin()) with check (is_admin());
create policy email_log_admin on email_log for all using (is_admin()) with check (is_admin());
create policy event_photos_admin on event_photos for all using (is_admin()) with check (is_admin());
create policy app_settings_admin on app_settings for all using (is_admin()) with check (is_admin());
create policy feedback_responses_admin on feedback_responses for all using (is_admin()) with check (is_admin());

-- =========================================================================
-- Public form: read and submit (callable without signing in)
-- =========================================================================

-- Everything the public form page needs, in one call. Returns null for an
-- unknown slug. `accepting` is false when the form is closed, past its
-- deadline, or its event is not published.
create or replace function get_public_form(form_slug text)
returns jsonb
language sql
security definer
stable
set search_path = public
as $$
  select jsonb_build_object(
    'slug', f.slug,
    'kind', f.kind,
    'title', f.title,
    'description', f.description,
    'questions', f.questions,
    'ask_seva', f.ask_seva,
    'ask_prasad', f.ask_prasad,
    'deadline', f.deadline,
    'accepting',
      f.status = 'open'
      and (f.deadline is null or f.deadline > now())
      and (e.id is null or e.status = 'published'),
    'event', case when e.id is null then null else jsonb_build_object(
      'name', e.name, 'venue', e.venue, 'starts_at', e.starts_at, 'ends_at', e.ends_at
    ) end,
    'seva_options', coalesce((
      select jsonb_agg(jsonb_build_object('id', st.id, 'name', st.name) order by st.sort_order, st.name)
      from event_seva es
      join seva_types st on st.id = es.seva_type_id
      where es.event_id = f.event_id and st.active
    ), '[]'::jsonb),
    'halls', (select value from app_settings where key = 'halls'),
    'years', (select value from app_settings where key = 'years'),
    'positions', (select value from app_settings where key = 'positions'),
    'categories', (select value from app_settings where key = 'categories')
  )
  from forms f
  left join events e on e.id = f.event_id
  where f.slug = lower(form_slug);
$$;
grant execute on function get_public_form(text) to anon, authenticated;

-- Submits a public form. `payload` is the form page's answers:
--   { "name", "email", "phone", "roll_no", "hall", "year", "position",
--     "category", "prasad", "seva_type_ids": [uuid…],
--     "answers": [ { "id", "label", "value" } … ] }
-- Registration forms return
--   { "result": "created" | "duplicate", "code": "<code>", "name": "…" }
-- where a duplicate returns the ORIGINAL registration's code, so the same
-- pass can be re-sent instead of issuing a second one.
-- Feedback forms return { "result": "created" }.
-- Errors (closed form, missing required field) raise with a readable message.
create or replace function submit_form(form_slug text, payload jsonb)
returns jsonb
language plpgsql
security definer
volatile
set search_path = public
as $$
declare
  f forms;
  e events;
  q jsonb;
  answer jsonb;
  v_name text := nullif(btrim(payload ->> 'name'), '');
  v_email text := lower(nullif(btrim(payload ->> 'email'), ''));
  v_roll text := upper(nullif(btrim(payload ->> 'roll_no'), ''));
  v_seva uuid[];
  v_existing registrations;
  v_new registrations;
  v_code text;
  v_feedback_event uuid;
  attempt integer;
begin
  select * into f from forms where slug = lower(form_slug);
  if not found then
    raise exception 'This form does not exist.' using errcode = 'P0002';
  end if;
  select * into e from events where id = f.event_id;

  if f.status <> 'open' or (f.deadline is not null and f.deadline <= now())
     or (e.id is not null and e.status <> 'published') then
    raise exception 'This form is no longer accepting responses.' using errcode = 'P0001';
  end if;

  -- Required custom questions must have a non-empty answer.
  for q in select * from jsonb_array_elements(f.questions) loop
    if coalesce((q ->> 'required')::boolean, false) then
      select a into answer
      from jsonb_array_elements(coalesce(payload -> 'answers', '[]'::jsonb)) a
      where a ->> 'id' = q ->> 'id';
      if answer is null
         or answer -> 'value' is null
         or answer -> 'value' = 'null'::jsonb
         or answer ->> 'value' = ''
         or answer -> 'value' = '[]'::jsonb then
        raise exception 'Please answer: %', q ->> 'label' using errcode = 'P0001';
      end if;
    end if;
  end loop;

  if f.kind = 'feedback' then
    v_feedback_event := coalesce(
      f.event_id,
      (select (value #>> '{}')::uuid from app_settings where key = 'current_feedback_event_id')
    );
    insert into feedback_responses (form_id, event_id, answers)
    values (f.id, v_feedback_event, coalesce(payload -> 'answers', '[]'::jsonb));
    return jsonb_build_object('result', 'created');
  end if;

  -- Registration: fixed fields.
  if v_name is null then
    raise exception 'Please enter your name.' using errcode = 'P0001';
  end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid email address.' using errcode = 'P0001';
  end if;

  -- Only seva types actually offered for this event are kept.
  select coalesce(array_agg(es.seva_type_id), '{}') into v_seva
  from event_seva es
  join seva_types st on st.id = es.seva_type_id and st.active
  where es.event_id = f.event_id
    and es.seva_type_id::text in (
      select jsonb_array_elements_text(coalesce(payload -> 'seva_type_ids', '[]'::jsonb))
    );

  -- Duplicate: same email, or same roll number, already registered on this form.
  select * into v_existing
  from registrations r
  where r.form_id = f.id and r.status = 'valid'
    and (lower(r.email) = v_email or (v_roll is not null and upper(r.roll_no) = v_roll))
  order by r.submitted_at
  limit 1;

  if found then
    insert into registrations (
      code, form_id, event_id, name, email, phone, roll_no, hall, year, position,
      category, prasad, seva_type_ids, answers, status, duplicate_of
    ) values (
      short_code(10), f.id, f.event_id, v_name, v_email,
      nullif(btrim(payload ->> 'phone'), ''), v_roll,
      nullif(payload ->> 'hall', ''), nullif(payload ->> 'year', ''),
      nullif(payload ->> 'position', ''), nullif(payload ->> 'category', ''),
      case when f.ask_prasad then nullif(payload ->> 'prasad', '') end,
      v_seva, coalesce(payload -> 'answers', '[]'::jsonb), 'duplicate', v_existing.id
    );
    return jsonb_build_object('result', 'duplicate', 'code', v_existing.code, 'name', v_existing.name);
  end if;

  -- New registration. Retry on the (astronomically unlikely) code collision.
  for attempt in 1..5 loop
    begin
      v_code := short_code(10);
      insert into registrations (
        code, form_id, event_id, name, email, phone, roll_no, hall, year, position,
        category, prasad, seva_type_ids, answers
      ) values (
        v_code, f.id, f.event_id, v_name, v_email,
        nullif(btrim(payload ->> 'phone'), ''), v_roll,
        nullif(payload ->> 'hall', ''), nullif(payload ->> 'year', ''),
        nullif(payload ->> 'position', ''), nullif(payload ->> 'category', ''),
        case when f.ask_prasad then nullif(payload ->> 'prasad', '') end,
        v_seva, coalesce(payload -> 'answers', '[]'::jsonb)
      )
      returning * into v_new;
      exit;
    exception when unique_violation then
      -- Either a code collision (retry) or a duplicate that arrived in the
      -- same instant as another submission: return the winner.
      select * into v_existing
      from registrations r
      where r.form_id = f.id and r.status = 'valid'
        and (lower(r.email) = v_email or (v_roll is not null and upper(r.roll_no) = v_roll))
      limit 1;
      if found then
        return jsonb_build_object('result', 'duplicate', 'code', v_existing.code, 'name', v_existing.name);
      end if;
    end;
  end loop;

  if v_new.id is null then
    raise exception 'Could not save your registration. Please try again.' using errcode = 'P0001';
  end if;

  -- Seva choices become pending volunteer rows.
  insert into event_volunteers (registration_id, event_id, seva_type_id)
  select v_new.id, v_new.event_id, unnest(v_seva)
  on conflict do nothing;

  return jsonb_build_object('result', 'created', 'code', v_new.code, 'name', v_new.name);
end;
$$;
grant execute on function submit_form(text, jsonb) to anon, authenticated;

-- =========================================================================
-- Check-in (Scanner and Admin roles)
-- =========================================================================

-- Takes whatever the camera read and the scan type. Returns
--   { "result": "checked_in" | "already" | "invalid" | "form_link"
--              | "not_allowed" | "wrong_event" | "duplicate_pass",
--     "name": "…", "event": "…", "scanned_at": "…" }
-- `for_event` is optional: when given, a pass for a different event is
-- rejected as wrong_event instead of being checked in.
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
  if not can_scan() then
    return jsonb_build_object('result', 'not_allowed');
  end if;
  if scan_type not in ('event', 'prasad') then
    raise exception 'Unknown scan type %', scan_type;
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
    -- Duplicates were given the original's code, so a duplicate's own code
    -- should never be in anyone's hands; treat it as invalid.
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

-- =========================================================================
-- Summary counts (Admin and Viewer roles)
-- =========================================================================

-- One event's numbers. Every total is the sum of its parts by construction:
-- people with a blank position/category are counted under "Not given"
-- rather than silently dropped, and duplicates are counted separately
-- instead of inflating the total.
create or replace function event_summary(for_event uuid)
returns jsonb
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  result jsonb;
begin
  if not can_view_summaries() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'registrations', (select count(*) from registrations where event_id = for_event and status = 'valid'),
    'duplicates', (select count(*) from registrations where event_id = for_event and status = 'duplicate'),
    'by_position', coalesce((
      select jsonb_object_agg(k, n) from (
        select coalesce(nullif(position, ''), 'Not given') k, count(*) n
        from registrations where event_id = for_event and status = 'valid' group by 1
      ) s), '{}'::jsonb),
    'by_category', coalesce((
      select jsonb_object_agg(k, n) from (
        select coalesce(nullif(category, ''), 'Not given') k, count(*) n
        from registrations where event_id = for_event and status = 'valid' group by 1
      ) s), '{}'::jsonb),
    'by_prasad', coalesce((
      select jsonb_object_agg(k, n) from (
        select coalesce(prasad, 'not_given') k, count(*) n
        from registrations where event_id = for_event and status = 'valid' group by 1
      ) s), '{}'::jsonb),
    'checked_in', (select count(*) from check_ins where event_id = for_event and type = 'event'),
    'prasad_served', (select count(*) from check_ins where event_id = for_event and type = 'prasad'),
    'checked_in_by_position', coalesce((
      select jsonb_object_agg(k, n) from (
        select coalesce(nullif(r.position, ''), 'Not given') k, count(*) n
        from check_ins c join registrations r on r.id = c.registration_id
        where c.event_id = for_event and c.type = 'event' group by 1
      ) s), '{}'::jsonb),
    'feedback', (select count(*) from feedback_responses where event_id = for_event)
  ) into result;

  return result;
end;
$$;
grant execute on function event_summary(uuid) to authenticated;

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

-- =========================================================================
-- Devotee permissions
-- =========================================================================
-- Source of truth: migrations/2026-12-12-devotee-permissions.sql (copied
-- here verbatim so this file still describes the whole database). It
-- supersedes the devotees.role column, the admin-only write policies and the
-- guard triggers defined earlier in this file.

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
-- Only the signed-in role is affected. On devotees a removed person can
-- still read their own row, which is how the app learns to show "your
-- access was removed" and sign them out.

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

-- Devotee access functions: migrations/2026-12-12-devotee-access-functions.sql (copied verbatim).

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
-- ===========================================================================
-- Home screen: Announcements and Events (admin-managed)
-- ===========================================================================
--
-- announcements  posters in the home carousel. Hidden from home once
--                show_until has passed; still listed under See All → Past.
-- home_events    the home "Events" shelf (title, date, image, descriptions).
--                Named home_events because `events` is already the Forms &
--                Attendance table. Separate from the Vaishnava calendar
--                (vaishnava_events) behind the "Events" tile.
-- home-media     public storage bucket for both sets of images.
--
-- Everyone signed in can read. Only admins (is_admin()) can insert, update
-- or delete — enforced here, not only by hiding buttons in the app.
--
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table if not exists announcements (
  id uuid primary key default gen_random_uuid(),
  -- Optional poster (text-only announcements have none).
  image_url text,
  -- Path inside the home-media bucket, so a replaced or deleted image's
  -- file can be removed too.
  image_path text,
  title text check (title is null or char_length(title) <= 120),
  text text,
  -- Background of a text-only card ("#RRGGBB"). Null = theme colour.
  card_color text check (card_color is null or card_color ~ '^#[0-9A-Fa-f]{6}$'),
  -- Last day (IST) the poster shows on home. Null = until deleted.
  show_until date,
  created_by uuid references devotees(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists announcements_created_at_idx on announcements (created_at desc);

create table if not exists home_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  event_date date not null,
  -- Optional wall-clock IST "HH:MM".
  event_time text check (event_time is null or event_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  short_description text not null check (char_length(btrim(short_description)) between 1 and 200),
  full_description text not null check (char_length(btrim(full_description)) > 0),
  image_url text,
  image_path text,
  created_by uuid references devotees(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists home_events_event_date_idx on home_events (event_date);

-- updated_at on every edit.
create or replace function touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists announcements_touch on announcements;
create trigger announcements_touch before update on announcements
  for each row execute function touch_updated_at();

drop trigger if exists home_events_touch on home_events;
create trigger home_events_touch before update on home_events
  for each row execute function touch_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Row-level security: read for signed-in devotees, write for admins
-- ---------------------------------------------------------------------------

alter table announcements enable row level security;
alter table home_events enable row level security;

drop policy if exists announcements_select on announcements;
create policy announcements_select on announcements
  for select using (is_admin() or auth.uid() is not null);
drop policy if exists announcements_insert on announcements;
create policy announcements_insert on announcements
  for insert with check (is_admin());
drop policy if exists announcements_update on announcements;
create policy announcements_update on announcements
  for update using (is_admin()) with check (is_admin());
drop policy if exists announcements_delete on announcements;
create policy announcements_delete on announcements
  for delete using (is_admin());

drop policy if exists home_events_select on home_events;
create policy home_events_select on home_events
  for select using (is_admin() or auth.uid() is not null);
drop policy if exists home_events_insert on home_events;
create policy home_events_insert on home_events
  for insert with check (is_admin());
drop policy if exists home_events_update on home_events;
create policy home_events_update on home_events
  for update using (is_admin()) with check (is_admin());
drop policy if exists home_events_delete on home_events;
create policy home_events_delete on home_events
  for delete using (is_admin());

-- Removed devotees are shut out of every table (2026-12-12-devotee-permissions.sql).
drop policy if exists announcements_not_removed on announcements;
create policy announcements_not_removed on announcements
  as restrictive for all to authenticated
  using (not (select is_removed())) with check (not (select is_removed()));
drop policy if exists home_events_not_removed on home_events;
create policy home_events_not_removed on home_events
  as restrictive for all to authenticated
  using (not (select is_removed())) with check (not (select is_removed()));

-- ---------------------------------------------------------------------------
-- 3. Storage: home-media bucket, public read, admin-only writes
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('home-media', 'home-media', true, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists home_media_public_read on storage.objects;
create policy home_media_public_read on storage.objects
  for select using (bucket_id = 'home-media');

drop policy if exists home_media_admin_insert on storage.objects;
create policy home_media_admin_insert on storage.objects
  for insert with check (bucket_id = 'home-media' and is_admin());

drop policy if exists home_media_admin_update on storage.objects;
create policy home_media_admin_update on storage.objects
  for update using (bucket_id = 'home-media' and is_admin());

drop policy if exists home_media_admin_delete on storage.objects;
create policy home_media_admin_delete on storage.objects
  for delete using (bucket_id = 'home-media' and is_admin());

-- ===========================================================================
-- Home screen: Program Information (admin-managed, no images)
-- ===========================================================================
--
-- programs  the temple's regular programs, shown under "Program Information"
--           on home. Each one either repeats every week on a weekday
--           (weekday 0 = Sunday … 6 = Saturday) or happens once on a date.
--           Exactly one of the two is set.
--
-- Everyone signed in can read. Only admins (is_admin()) can insert, update
-- or delete — enforced here, not only by hiding buttons in the app.
--
-- Safe to run more than once. Needs touch_updated_at() from
-- 2026-12-14-home-announcements-and-events.sql (re-created here anyway).

create table if not exists programs (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  weekday smallint check (weekday between 0 and 6),
  program_date date,
  -- Wall-clock IST "HH:MM".
  start_time text not null check (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_time text check (end_time is null or end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  venue text check (venue is null or char_length(venue) <= 120),
  details text check (details is null or char_length(details) <= 500),
  created_by uuid references devotees(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint programs_weekly_or_dated check ((weekday is null) <> (program_date is null))
);

create index if not exists programs_weekday_idx on programs (weekday);
create index if not exists programs_program_date_idx on programs (program_date);

create or replace function touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists programs_touch_updated_at on programs;
create trigger programs_touch_updated_at
  before update on programs
  for each row execute function touch_updated_at();

alter table programs enable row level security;

drop policy if exists programs_select on programs;
create policy programs_select on programs
  for select using (is_admin() or auth.uid() is not null);
drop policy if exists programs_insert on programs;
create policy programs_insert on programs
  for insert with check (is_admin());
drop policy if exists programs_update on programs;
create policy programs_update on programs
  for update using (is_admin()) with check (is_admin());
drop policy if exists programs_delete on programs;
create policy programs_delete on programs
  for delete using (is_admin());

-- Removed devotees are shut out of every table (2026-12-12-devotee-permissions.sql).
drop policy if exists programs_not_removed on programs;
create policy programs_not_removed on programs
  as restrictive for all to authenticated
  using (not (select is_removed())) with check (not (select is_removed()));

-- ===========================================================================
-- Profile & Yatra: private Aadhaar number (2026-12-26-profile-phone-and-id-proof.sql)
-- ===========================================================================

grant insert (mobile) on devotees to authenticated;
grant update (mobile) on devotees to authenticated;

create table if not exists devotee_id_proofs (
  devotee_id uuid primary key references devotees (id) on delete cascade,
  aadhaar_number text check (aadhaar_number is null or aadhaar_number ~ '^\d{12}$'),
  updated_at timestamptz not null default now()
);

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

drop policy if exists devotee_id_proofs_not_removed on devotee_id_proofs;
create policy devotee_id_proofs_not_removed on devotee_id_proofs
  as restrictive for all to authenticated
  using (not (select is_removed())) with check (not (select is_removed()));


-- ===========================================================================
-- Deity Darshan Archive, Likes & Featured Festival Albums (Google Drive)
-- (2026-12-27-deity-darshan-archive.sql)
-- ===========================================================================

create table if not exists darshan_albums (
  id uuid primary key default gen_random_uuid(),
  festival_id text check (festival_id is null or char_length(btrim(festival_id)) between 1 and 80),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '',
  festival_date date,
  drive_folder_id text not null check (char_length(btrim(drive_folder_id)) between 1 and 160),
  cover_drive_file_id text check (cover_drive_file_id is null or char_length(btrim(cover_drive_file_id)) between 1 and 160),
  badge_label text not null default 'Deity Darshan' check (char_length(btrim(badge_label)) between 1 and 40),
  is_featured boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid references devotees(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists darshan_albums_featured_idx
  on darshan_albums (is_featured, sort_order asc, festival_date desc nulls last, created_at desc);
create index if not exists darshan_albums_festival_id_idx
  on darshan_albums (festival_id) where festival_id is not null;
create index if not exists darshan_albums_festival_date_idx
  on darshan_albums (festival_date desc nulls last);

create table if not exists darshan_daily_links (
  darshan_date date primary key,
  drive_folder_id text not null check (char_length(btrim(drive_folder_id)) between 1 and 160),
  title text check (title is null or char_length(title) <= 120),
  caption text,
  created_by uuid references devotees(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists darshan_daily_links_date_desc_idx
  on darshan_daily_links (darshan_date desc);

create table if not exists darshan_likes (
  devotee_id uuid not null references devotees(id) on delete cascade default auth.uid(),
  drive_file_id text not null check (char_length(btrim(drive_file_id)) between 1 and 160),
  darshan_date date,
  album_id uuid references darshan_albums(id) on delete set null,
  photo_name text,
  created_at timestamptz not null default now(),
  primary key (devotee_id, drive_file_id)
);

create index if not exists darshan_likes_file_idx on darshan_likes (drive_file_id);
create index if not exists darshan_likes_devotee_created_idx on darshan_likes (devotee_id, created_at desc);

drop trigger if exists darshan_albums_touch on darshan_albums;
create trigger darshan_albums_touch before update on darshan_albums
  for each row execute function touch_updated_at();

drop trigger if exists darshan_daily_links_touch on darshan_daily_links;
create trigger darshan_daily_links_touch before update on darshan_daily_links
  for each row execute function touch_updated_at();

create or replace function darshan_like_counts(file_ids text[])
returns table (drive_file_id text, likes_count bigint)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or is_removed() then
    return;
  end if;
  return query
    select dl.drive_file_id, count(*)::bigint as likes_count
    from darshan_likes dl
    where dl.drive_file_id = any(file_ids)
    group by dl.drive_file_id;
end;
$$;
grant execute on function darshan_like_counts(text[]) to authenticated;

alter table darshan_albums enable row level security;
alter table darshan_daily_links enable row level security;
alter table darshan_likes enable row level security;

drop policy if exists darshan_albums_select on darshan_albums;
create policy darshan_albums_select on darshan_albums
  for select to authenticated using (auth.uid() is not null);
drop policy if exists darshan_albums_insert on darshan_albums;
create policy darshan_albums_insert on darshan_albums
  for insert to authenticated with check ((select has_permission('manage_darshan')));
drop policy if exists darshan_albums_update on darshan_albums;
create policy darshan_albums_update on darshan_albums
  for update to authenticated using ((select has_permission('manage_darshan'))) with check ((select has_permission('manage_darshan')));
drop policy if exists darshan_albums_delete on darshan_albums;
create policy darshan_albums_delete on darshan_albums
  for delete to authenticated using ((select has_permission('manage_darshan')));

drop policy if exists darshan_daily_links_select on darshan_daily_links;
create policy darshan_daily_links_select on darshan_daily_links
  for select to authenticated using (auth.uid() is not null);
drop policy if exists darshan_daily_links_insert on darshan_daily_links;
create policy darshan_daily_links_insert on darshan_daily_links
  for insert to authenticated with check ((select has_permission('manage_darshan')));
drop policy if exists darshan_daily_links_update on darshan_daily_links;
create policy darshan_daily_links_update on darshan_daily_links
  for update to authenticated using ((select has_permission('manage_darshan'))) with check ((select has_permission('manage_darshan')));
drop policy if exists darshan_daily_links_delete on darshan_daily_links;
create policy darshan_daily_links_delete on darshan_daily_links
  for delete to authenticated using ((select has_permission('manage_darshan')));

drop policy if exists darshan_likes_select on darshan_likes;
create policy darshan_likes_select on darshan_likes
  for select to authenticated using (devotee_id = auth.uid());
drop policy if exists darshan_likes_insert on darshan_likes;
create policy darshan_likes_insert on darshan_likes
  for insert to authenticated with check (devotee_id = auth.uid());
drop policy if exists darshan_likes_delete on darshan_likes;
create policy darshan_likes_delete on darshan_likes
  for delete to authenticated using (devotee_id = auth.uid());

drop policy if exists darshan_albums_not_removed on darshan_albums;
create policy darshan_albums_not_removed on darshan_albums
  as restrictive for all to authenticated
  using (not (select is_removed())) with check (not (select is_removed()));

drop policy if exists darshan_daily_links_not_removed on darshan_daily_links;
create policy darshan_daily_links_not_removed on darshan_daily_links
  as restrictive for all to authenticated
  using (not (select is_removed())) with check (not (select is_removed()));

drop policy if exists darshan_likes_not_removed on darshan_likes;
create policy darshan_likes_not_removed on darshan_likes
  as restrictive for all to authenticated
  using (not (select is_removed())) with check (not (select is_removed()));


-- ===========================================================================
-- Notices: automatic 1-month retention cleanup (2026-12-28-notices-auto-cleanup.sql)
-- ===========================================================================

create index if not exists notifications_created_at_idx
  on notifications (created_at);

create or replace function cleanup_old_notifications()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted_count integer;
begin
  delete from notifications
  where created_at < now() - interval '1 month'
    and coalesce(send_at, created_at) < now() - interval '1 month';

  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

grant execute on function cleanup_old_notifications() to authenticated;

create or replace function trigger_cleanup_old_notifications()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.cleanup_old_notifications();
  return null;
end;
$$;

drop trigger if exists notifications_auto_cleanup on notifications;
create trigger notifications_auto_cleanup
  after insert on notifications
  for each statement execute function trigger_cleanup_old_notifications();


-- ===========================================================================
-- Daily Seva: automatic cleanup of backdated slots & bookings
-- (2026-12-29-daily-seva-auto-cleanup.sql)
-- ===========================================================================

create or replace function cleanup_past_daily_sevas()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted_count integer;
begin
  delete from daily_sevas
  where seva_date < (now() at time zone 'Asia/Kolkata')::date;

  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

grant execute on function cleanup_past_daily_sevas() to authenticated;

create or replace function trigger_cleanup_past_daily_sevas()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.cleanup_past_daily_sevas();
  return null;
end;
$$;

drop trigger if exists daily_sevas_auto_cleanup on daily_sevas;
create trigger daily_sevas_auto_cleanup
  after insert on daily_sevas
  for each statement execute function trigger_cleanup_past_daily_sevas();
