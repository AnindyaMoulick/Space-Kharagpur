-- Global search across the Video section.
--
-- Run this once in the Supabase SQL editor, after
-- 2026-08-12-video-metadata.sql — it needs the `search_tsv` column and the
-- GIN index that migration adds.

-- A function rather than a client-side .textSearch() call, so the ranking
-- expression lives in one place and every caller gets the same order.
--
-- Invoker rights (no `security definer`), so the classes RLS policy still
-- decides what a caller may see.
--
-- The coalesce(nullif(q, ''), 'a') in the ORDER BY is not decoration:
-- websearch_to_tsquery('') is an empty query, ts_rank against it is 0 for
-- every row, and Postgres still has to evaluate it. The placeholder keeps
-- the expression valid for the empty-query case, where the where clause has
-- already let everything through and created_at is doing the ordering.
create or replace function search_classes(q text)
returns setof classes
language sql
stable
as $$
  select * from classes
  where hidden = false
    and is_short = false
    and (q = '' or search_tsv @@ websearch_to_tsquery('english', q))
  order by ts_rank(search_tsv, websearch_to_tsquery('english', coalesce(nullif(q, ''), 'a'))) desc,
           created_at desc
  limit 50;
$$;

-- Verify:
--
--   select id, title from search_classes('gita');
--   select count(*) from search_classes('');   -- expect up to 50
