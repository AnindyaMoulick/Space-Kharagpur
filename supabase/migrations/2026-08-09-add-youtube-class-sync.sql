-- Classes come from YouTube automatically, instead of an admin pasting a
-- video ID into the "Add class" form for every upload.
--
-- What changes, and what deliberately does not:
--
--   * The media itself still lives on YouTube. Nothing is uploaded to
--     Supabase storage by this feature — a `classes` row is a pointer
--     (video ID + title + published date), which is exactly what the table
--     already was. The row is what makes the app able to render the list
--     without calling YouTube on every visit; without it the app would
--     re-fetch the channel on every cold start, which is the opposite of
--     what was asked for.
--
--   * Only uploads published from the moment this migration runs are
--     picked up. `youtube_sync_state.sync_since` defaults to now(), and
--     the sync walks the uploads playlist newest-first and stops as soon
--     as it sees something older. The existing back catalogue is not
--     imported. The four hand-added rows already in `classes` keep working
--     untouched — they are `source = 'manual'`.
--
--   * Video and audio both come from the one channel. There is no
--     "audio upload" on YouTube, so the two tabs are split by matching the
--     video title against `audio_title_pattern` — anything that matches is
--     an audio class, everything else is a video class. The pattern is a
--     column rather than a constant so the rule can be changed without a
--     code deploy.
--
-- The sync itself is supabase/functions/sync-youtube-classes/, scheduled by
-- supabase/youtube-sync-cron.sql. That scheduling file is separate for the
-- same reason supabase/reminders.sql is: it needs pg_cron and pg_net, both
-- of which are per-project opt-ins in the Supabase dashboard.
--
-- Run this once in the Supabase SQL editor for the live project.

-- =========================================================================
-- classes: kind, provenance, and the YouTube publish date
-- =========================================================================

alter table classes
  add column if not exists kind text not null default 'video'
    check (kind in ('video', 'audio')),
  add column if not exists source text not null default 'manual'
    check (source in ('manual', 'youtube')),
  -- When YouTube says the video went up — not when we happened to sync it.
  -- Ordering on created_at would bunch every backfilled row together at
  -- whatever minute the sync ran.
  add column if not exists youtube_published_at timestamptz;

-- The sync upserts on this, so re-running it (or two runs overlapping) can
-- never produce a duplicate class for the same video.
create unique index if not exists classes_youtube_id_key
  on classes (youtube_id);

create index if not exists classes_kind_published_idx
  on classes (kind, youtube_published_at desc nulls last);

-- =========================================================================
-- youtube_sync_state
-- =========================================================================
-- Single-row config + bookmark table. `id boolean primary key check (id)`
-- is the standard one-row-table trick: the only value that satisfies both
-- the primary key and the check is `true`, so a second row is impossible.

create table if not exists youtube_sync_state (
  id boolean primary key default true check (id),

  -- Either a channel ID ("UC...") or a handle ("@SpaceKharagpur"). Null
  -- means the sync is not configured yet and the function exits without
  -- touching anything.
  channel_id text,

  -- POSIX regex, matched case-insensitively against the video title. A
  -- title that matches becomes an audio class; everything else is a video
  -- class.
  audio_title_pattern text not null default '(kirtan|bhajan|audio only|audio-only)',

  -- [[pattern, tag], ...] applied in order against the title; the first
  -- match supplies the class's `tag` (the filter chips on the Classes
  -- screen). No match leaves the tag null, which the UI already handles.
  -- Seeded to match how the existing hand-added classes are titled
  -- ("SB 6.8.13 - 17 | ...").
  tag_rules jsonb not null default
    '[["^\\s*SB\\b","Srimad Bhagavatam"],
      ["^\\s*BG\\b","Bhagavad Gita"],
      ["^\\s*CC\\b","Caitanya Caritamrta"],
      ["\\bkirtan\\b","Kirtan"]]'::jsonb,

  -- The "from today" line. Uploads published before this are ignored, so
  -- the back catalogue never floods in. Defaults to whenever this
  -- migration is applied.
  sync_since timestamptz not null default now(),

  -- Observability for a job nobody is watching: the admin Classes screen
  -- surfaces these so a silently-broken sync (expired API key, quota
  -- exhausted, renamed channel) is visible in the app instead of only in
  -- the function logs.
  last_run_at timestamptz,
  last_success_at timestamptz,
  last_error text,
  last_inserted_count integer not null default 0,
  updated_at timestamptz not null default now()
);

insert into youtube_sync_state (id) values (true) on conflict (id) do nothing;

alter table youtube_sync_state enable row level security;

-- Readable by any signed-in devotee: the Classes screen shows "last
-- updated" from it, and there is nothing sensitive in the row — the
-- YouTube API key lives in the function's environment, never here.
drop policy if exists youtube_sync_state_select on youtube_sync_state;
create policy youtube_sync_state_select on youtube_sync_state
  for select using (auth.uid() is not null);

-- Only an admin can retarget the channel or change the split rule. The
-- sync function itself writes with the service role, which bypasses RLS.
drop policy if exists youtube_sync_state_update on youtube_sync_state;
create policy youtube_sync_state_update on youtube_sync_state
  for update using (is_admin()) with check (is_admin());

-- No insert or delete policy: the single row is created here and is not
-- meant to be replaced from the client.

-- =========================================================================
-- Backfill provenance for the rows that predate this migration
-- =========================================================================
-- They were added by hand through the "Add class" form, so they are
-- manual/video by definition. Ordering needs a publish date, and the only
-- one we have for them is when the row was created.

update classes
set youtube_published_at = coalesce(youtube_published_at, created_at)
where youtube_published_at is null;
