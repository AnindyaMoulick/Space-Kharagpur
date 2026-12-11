-- Videos that have vanished from the channel.
--
-- Run this once in the Supabase SQL editor, after
-- 2026-08-12-video-metadata.sql.
--
-- A third state, deliberately not `hidden`. The two facts are different and
-- the app has to be able to tell them apart:
--
--   hidden     — an admin deleted this class in the app. It stays gone even
--                though the video is still on the channel.
--   removed_at — YouTube no longer lists this video. Nobody in the app
--                decided anything; the source changed underneath us.
--
-- Overloading `hidden` for the second would make an admin's decision
-- indistinguishable from an upstream deletion, and would silently un-delete
-- nothing while making a re-appeared video impossible to detect.

alter table classes
  add column if not exists removed_at timestamptz;

-- Listings filter on this, so it is worth an index once a channel has any
-- history of removals at all. Partial: the overwhelming majority of rows
-- are null, and those are the ones the listings want.
create index if not exists classes_removed_at_idx
  on classes (removed_at) where removed_at is not null;

-- Section counts must agree with what opening the section shows.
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
    and c.removed_at is null
  group by c.section_id;
$$;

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

-- Verify:
--
--   select count(*) from classes where removed_at is not null;   -- expect 0 initially
--
-- And, after a sync that removed something, that it was the right thing:
--
--   select title, removed_at from classes where removed_at is not null order by removed_at desc;
