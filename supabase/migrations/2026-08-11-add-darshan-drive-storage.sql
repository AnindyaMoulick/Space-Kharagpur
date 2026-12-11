-- Darshan photos move to Google Drive.
--
-- Additive only: `image_path` becomes nullable and three drive_* columns
-- appear alongside it. Existing rows keep working exactly as they did — they
-- have image_path set and drive_file_id null, and the app reads the storage
-- bucket for those and the Drive proxy for new ones. Nothing is backfilled or
-- migrated; the two coexist for as long as the old rows are worth keeping.
--
-- Run this once in the Supabase SQL editor for the live project.

alter table darshans
  add column if not exists drive_file_id text,
  add column if not exists drive_thumb_file_id text,
  add column if not exists drive_folder_id text;

-- Was NOT NULL when the bucket was the only backend.
alter table darshans alter column image_path drop not null;

-- Exactly one backend per row: bucket path or Drive file, never neither.
alter table darshans drop constraint if exists darshans_has_storage;
alter table darshans add constraint darshans_has_storage
  check (image_path is not null or drive_file_id is not null);

create unique index if not exists darshans_drive_file_id_key
  on darshans (drive_file_id)
  where drive_file_id is not null;

-- =========================================================================
-- drive_folders — the year/month folder id cache
-- =========================================================================
-- Without it every upload would re-ask Drive "does 2026/August exist?", and
-- two uploads racing on the 1st of a month could each create their own
-- "August". The unique path is what makes that race converge on one folder.

create table if not exists drive_folders (
  id uuid primary key default gen_random_uuid(),
  /** Path below the configured root, e.g. "2026/August". */
  path text not null unique,
  drive_folder_id text not null,
  created_at timestamptz not null default now()
);

-- =========================================================================
-- drive_orphans — Drive files whose delete failed
-- =========================================================================
-- darshan-drive-delete removes the row first and the files second (see that
-- function for why). If Drive refuses, the file id lands here so it can be
-- swept up later instead of being silently lost.

create table if not exists drive_orphans (
  id uuid primary key default gen_random_uuid(),
  drive_file_id text not null,
  /** The darshan the file belonged to. Not a foreign key — that row is already gone. */
  darshan_id uuid,
  created_at timestamptz not null default now(),
  cleaned_at timestamptz
);

-- Both tables are backend bookkeeping. RLS on with no policies at all means
-- no anon/authenticated client can read or write them; the edge functions use
-- the service role, which bypasses RLS.
alter table drive_folders enable row level security;
alter table drive_orphans enable row level security;
