-- Video metadata: everything videos.list gives us, plus the columns the
-- Shorts filter, the chapter scrubber, search and class push need.
--
-- Run this once in the Supabase SQL editor, after
-- 2026-08-12-video-sections.sql. Every statement is idempotent, so it is
-- safe to re-run — except that re-running will *not* re-backdate `notified`
-- for rows added in between (see the note on that statement below).
--
-- Verify each object exists afterwards rather than trusting a green result:
-- a long script has silently truncated at a `$$` block in the Dashboard
-- editor on this project before. The check queries are at the bottom.

-- classes: metadata from videos.list ----------------------------------

alter table classes
  add column if not exists description  text not null default '',
  -- Nullable rather than defaulted, all three: null means "this row
  -- predates the metadata sync", which is distinguishable from a genuine
  -- zero. The next sync fills them.
  add column if not exists duration_s   int,
  add column if not exists thumb_url    text,
  add column if not exists view_count   bigint not null default 0,
  add column if not exists published_at timestamptz,
  -- A Short is flagged, never hidden: `hidden` means "an admin deleted
  -- this", and overloading it would make the two indistinguishable.
  add column if not exists is_short     boolean not null default false,
  add column if not exists notified     boolean not null default false,
  -- Parsed from the description on every sync.
  add column if not exists chapters_auto   jsonb not null default '[]',
  -- Nullable on purpose: the client resolves
  -- coalesce(chapters_manual, chapters_auto), so null means "nobody has
  -- overridden this", which an empty array could not express.
  add column if not exists chapters_manual jsonb;

-- Every row that exists before push is built must never notify. This is the
-- single most damaging line to omit in this whole migration, and its
-- absence is silent until the first sync after push ships fans out a
-- notification for every video in the channel's history.
update classes set notified = true where notified = false;

-- No new unique index for the sync's upsert. The plan called for a partial
-- unique index on (youtube_id) where source = 'youtube' to back an
-- `onConflict: "youtube_id"` upsert; both halves of that turned out wrong:
--
--   * the index already exists, as classes_youtube_source_id_key from
--     2026-08-10-add-youtube-sync.sql;
--   * PostgREST emits `on conflict (youtube_id)` with no where clause, and
--     Postgres cannot infer a *partial* index from that — it fails with
--     "there is no unique or exclusion constraint matching the ON CONFLICT
--     specification". Making it inferable would mean dropping the partial
--     predicate, which exists so two hand-added classes may point at the
--     same video.
--
-- The sync upserts on the primary key instead: it already reads every
-- synced row, so it knows their ids.

-- Search ---------------------------------------------------------------

-- Generated, so it can never drift from the columns it summarises. Title
-- outranks description (weights A and B).
alter table classes add column if not exists search_tsv tsvector
  generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'B')
  ) stored;

create index if not exists classes_search_idx on classes using gin (search_tsv);

-- Section counts ------------------------------------------------------

-- Replaced only to add the Shorts filter, so a section's count matches what
-- opening it actually shows. Everything else is as it was.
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
    and c.is_short = false
  group by c.section_id;
$$;

-- Push opt-in ----------------------------------------------------------

-- Defaults true, matching the darshan opt-in: a devotee who installed the
-- app to follow the classes should not have to go and switch them on.
alter table devotees
  add column if not exists class_notifications_enabled boolean not null default true;

-- Verify ---------------------------------------------------------------
--
-- Expect 10 rows (the nine added columns plus search_tsv), and one index:
--
--   select column_name from information_schema.columns
--   where table_schema = 'public' and table_name = 'classes'
--     and column_name in ('description','duration_s','thumb_url','view_count',
--                         'published_at','is_short','notified','chapters_auto',
--                         'chapters_manual','search_tsv')
--   order by column_name;
--
--   select indexname from pg_indexes where tablename = 'classes'
--     and indexname = 'classes_search_idx';
--
--   select column_name from information_schema.columns
--   where table_schema = 'public' and table_name = 'devotees'
--     and column_name = 'class_notifications_enabled';
--
-- And that nothing is left to notify from the channel's history:
--
--   select count(*) from classes where notified = false;   -- expect 0
