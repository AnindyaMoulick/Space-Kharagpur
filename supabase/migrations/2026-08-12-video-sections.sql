-- Video section rebuild: categories + real sections, admin-only writes.
--
-- What changes, and why:
--
--   * A "section" used to be the free-text `tag` on whichever class
--     happened to introduce it. That made a section un-renameable,
--     un-deletable, un-orderable, and impossible to point a YouTube
--     playlist at. Sections become their own table here, and `tag` is
--     backfilled into it and dropped.
--
--   * Every section belongs to a category ("Bhagavad Gita", "Bhagavatam",
--     …). The category vocabulary is deliberately a plain text column with
--     no check constraint: adding a category later is a one-line change to
--     CLASS_CATEGORIES in packages/api/src/types.ts, not a migration.
--
--   * class_sections.youtube_playlist_id is the mapping the YouTube sync
--     uses: items of that playlist become classes inside that section (and
--     inherit its category). Videos found only on the channel's uploads
--     playlist stay unsectioned and show under "Unsorted" — the sync never
--     guesses a section from a video title.
--
--   * Adding/editing/removing a class becomes admin-only, matching the
--     Audio tab. Devotees read.
--
-- The Audio tables are untouched by this migration.
--
-- Run this once in the Supabase SQL editor for the live project.

-- class_sections ------------------------------------------------------

create table if not exists class_sections (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  -- Slug from CLASS_CATEGORIES (bhagavad_gita, bhagavatam, other, …). No
  -- check constraint on purpose — see the note above.
  category text not null default 'other',
  -- Sort order within its category. Ties fall back to name.
  position integer not null default 0,
  -- Set when this section mirrors a YouTube playlist; null for a purely
  -- manual section. The sync finds "its" section by this id, so renaming
  -- the section in the app never breaks the link.
  youtube_playlist_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One section per playlist, so two sections can't fight over the same
-- videos on every sync run.
create unique index if not exists class_sections_youtube_playlist_id_key
  on class_sections (youtube_playlist_id)
  where youtube_playlist_id is not null;

-- Case-insensitive: "Chapter 1" and "chapter 1" inside one category are the
-- same section as far as an admin is concerned.
create unique index if not exists class_sections_category_name_key
  on class_sections (category, lower(name));

create index if not exists class_sections_category_position_idx
  on class_sections (category, position, name);

-- classes -------------------------------------------------------------

-- updated_at doubles as an "edited by a human" marker for the sync: it
-- inserts synced rows with updated_at equal to created_at, and both app
-- mutations stamp it with now(), so the sync refreshes a title renamed on
-- YouTube only while the two still match. Rows that predate this column get
-- default now() and so are treated as edited — conservative, and it only
-- means their titles are left exactly as they are.
alter table classes
  add column if not exists category text,
  add column if not exists section_id uuid references class_sections (id) on delete set null,
  add column if not exists position integer not null default 0,
  add column if not exists updated_at timestamptz not null default now();

-- Backfill the old free-text tags into real sections before dropping the
-- column. The tag name is matched exactly against the two known category
-- names — nothing is inferred from video titles, so anything unrecognised
-- lands in 'other' for an admin to re-file rather than being guessed at.
do $$
declare
  v_tag text;
  v_name text;
  v_category text;
  v_section uuid;
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'classes' and column_name = 'tag'
  ) then
    for v_tag in
      select distinct tag from classes where tag is not null and btrim(tag) <> ''
    loop
      v_name := btrim(v_tag);
      v_category := case lower(v_name)
        when 'bhagavad gita' then 'bhagavad_gita'
        when 'bhagavad-gita' then 'bhagavad_gita'
        when 'gita' then 'bhagavad_gita'
        when 'bhagavatam' then 'bhagavatam'
        when 'srimad bhagavatam' then 'bhagavatam'
        else 'other'
      end;

      v_section := null;
      insert into class_sections (name, category)
      values (v_name, v_category)
      on conflict do nothing
      returning id into v_section;

      if v_section is null then
        select id into v_section
        from class_sections
        where category = v_category and lower(name) = lower(v_name)
        limit 1;
      end if;

      update classes
      set section_id = v_section, category = v_category
      where btrim(tag) = v_name;
    end loop;
  end if;
end $$;

alter table classes drop column if exists tag;

create index if not exists classes_section_idx
  on classes (section_id, position, created_at desc);

create index if not exists classes_category_idx on classes (category);

-- Row-level security ---------------------------------------------------

alter table class_sections enable row level security;

drop policy if exists class_sections_select on class_sections;
create policy class_sections_select on class_sections
  for select using (auth.uid() is not null);

drop policy if exists class_sections_insert on class_sections;
create policy class_sections_insert on class_sections
  for insert with check (is_admin());

drop policy if exists class_sections_update on class_sections;
create policy class_sections_update on class_sections
  for update using (is_admin());

drop policy if exists class_sections_delete on class_sections;
create policy class_sections_delete on class_sections
  for delete using (is_admin());

-- Videos are now admin-managed, like Audio. `created_by = auth.uid()` is
-- kept on insert so a row still records which admin added it.
drop policy if exists classes_insert on classes;
create policy classes_insert on classes
  for insert with check (is_admin() and created_by = auth.uid());

drop policy if exists classes_delete on classes;
create policy classes_delete on classes
  for delete using (is_admin());

-- Section overview -----------------------------------------------------

-- One round trip for the whole Video landing screen: how many videos each
-- section holds, and the newest one's id for the section's thumbnail. The
-- alternative — fetching every class row and counting client-side — is
-- what stops scaling once the channel has thousands of videos.
--
-- Invoker rights (no `security definer`), so the classes RLS policy above
-- still decides what a caller can count. The `section_id is null` row is
-- the "Unsorted" bucket the app shows last.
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
  group by c.section_id;
$$;
