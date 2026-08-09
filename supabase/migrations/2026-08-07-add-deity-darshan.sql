-- Deity Darshan: daily Deity photographs, browsable by everyone (including
-- signed-out visitors — this is the one feature in the app anon gets read
-- access to), plus per-devotee favorites.
--
-- Any signed-in devotee can add a photo (not admin-only) — `created_by`
-- tracks who, so a contributor can see and manage their own pending
-- submission even before an admin publishes it. Publishing/unpublishing an
-- already-published darshan, and deleting someone else's, both stay
-- admin-only — the moderation boundary is "can this go live / stay live",
-- not "can this be added".
--
-- `devotee_id` (not `user_id`/`auth.users` as a first draft might reach for)
-- on darshan_favorites to match every other per-devotee table in this
-- schema (service_volunteers, admin_messages, ...) — devotees.id already
-- *is* the auth.users id 1:1, so referencing devotees keeps the same
-- join/RLS shape as the rest of the app instead of introducing a second
-- convention.
--
-- Run this once in the Supabase SQL editor for the live project (see
-- docs/follow-up.md — migrations here have historically been applied by
-- hand, not via `schema.sql` directly).

create table if not exists darshans (
  id uuid primary key default gen_random_uuid(),
  darshan_date date not null,
  slot text not null check (
    slot in ('mangala_aarti', 'shringar', 'raj_bhoga', 'dhoop', 'sandhya', 'shayana', 'special')
  ),
  title text,
  caption text,
  -- Path within the "darshan-images" storage bucket, not a full URL — see
  -- getDarshanImageUrl() in packages/api/src/queries/darshan.ts.
  image_path text not null,
  thumb_path text,
  width int,
  height int,
  -- Whoever added this — any signed-in devotee, not just admin. Null means
  -- the uploader's account was later deleted; the darshan itself outlives
  -- that (on delete set null, not cascade).
  created_by uuid references devotees (id) on delete set null,
  -- Nothing is visible to anyone but the uploader and admins until this
  -- flips to true (see darshans_select) — every submission is reviewed
  -- before it's public, regardless of who added it.
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  unique (darshan_date, slot)
);

create index if not exists darshans_date_slot_idx on darshans (darshan_date desc, slot);

create table if not exists darshan_favorites (
  devotee_id uuid not null references devotees (id) on delete cascade,
  darshan_id uuid not null references darshans (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (devotee_id, darshan_id)
);

-- Per-devotee opt-in for the "new Darshan published" push notification —
-- a plain column on devotees rather than a separate preferences table,
-- same shape as is_admin: one flag, checked at send time.
alter table devotees add column if not exists darshan_notifications_enabled boolean not null default true;

alter table darshans enable row level security;
alter table darshan_favorites enable row level security;

-- darshans: is_admin() sees everything (including everyone's unpublished,
-- for review); a devotee also sees their own unpublished submissions
-- (created_by = auth.uid()) so they're not uploading into a black hole;
-- everyone else — including anon, deliberately, this is the one table in
-- the app anon gets a read policy on — sees only published rows.
drop policy if exists darshans_select on darshans;
create policy darshans_select on darshans
  for select using (is_admin() or is_published = true or created_by = auth.uid());

-- Any signed-in devotee can add a darshan — created_by = auth.uid() is
-- required, not optional, so nobody can submit a photo under someone
-- else's name.
drop policy if exists darshans_insert on darshans;
create policy darshans_insert on darshans
  for insert with check (auth.uid() is not null and created_by = auth.uid());

-- A devotee can only edit/unpublish-again their OWN submission, and only
-- while it's still unpublished — once admin publishes it, it's "official"
-- and only admin can touch it further (caption edits, unpublish, etc).
drop policy if exists darshans_update on darshans;
create policy darshans_update on darshans
  for update using (is_admin() or (created_by = auth.uid() and is_published = false));

drop policy if exists darshans_delete on darshans;
create policy darshans_delete on darshans
  for delete using (is_admin() or (created_by = auth.uid() and is_published = false));

-- darshan_favorites: a devotee only ever sees/writes their own favorites —
-- no admin bypass needed here, there's nothing for an admin to moderate.
drop policy if exists darshan_favorites_select on darshan_favorites;
create policy darshan_favorites_select on darshan_favorites
  for select using (devotee_id = auth.uid());

drop policy if exists darshan_favorites_insert on darshan_favorites;
create policy darshan_favorites_insert on darshan_favorites
  for insert with check (devotee_id = auth.uid());

drop policy if exists darshan_favorites_delete on darshan_favorites;
create policy darshan_favorites_delete on darshan_favorites
  for delete using (devotee_id = auth.uid());

-- Storage: public read (anon browses Darshan same as everyone). Writes are
-- owner-scoped by path, not admin-only — same shape as the "avatars"
-- bucket, not "audio": any devotee can add a darshan, so the upload path
-- is "{devotee_id}/{date}/{slot}-{stamp}.jpg" (see useCreateDarshan in
-- packages/api/src/queries/darshan.ts) and the policy checks that leading
-- folder segment against auth.uid(), same trick avatars uses.
insert into storage.buckets (id, name, public)
values ('darshan-images', 'darshan-images', true)
on conflict (id) do nothing;

drop policy if exists darshan_images_public_read on storage.objects;
create policy darshan_images_public_read on storage.objects
  for select using (bucket_id = 'darshan-images');

drop policy if exists darshan_images_admin_insert on storage.objects;
drop policy if exists darshan_images_owner_insert on storage.objects;
create policy darshan_images_owner_insert on storage.objects
  for insert with check (
    bucket_id = 'darshan-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists darshan_images_admin_update on storage.objects;
drop policy if exists darshan_images_owner_or_admin_update on storage.objects;
create policy darshan_images_owner_or_admin_update on storage.objects
  for update using (
    bucket_id = 'darshan-images'
    and (is_admin() or (storage.foldername(name))[1] = auth.uid()::text)
  );

drop policy if exists darshan_images_admin_delete on storage.objects;
drop policy if exists darshan_images_owner_or_admin_delete on storage.objects;
create policy darshan_images_owner_or_admin_delete on storage.objects
  for delete using (
    bucket_id = 'darshan-images'
    and (is_admin() or (storage.foldername(name))[1] = auth.uid()::text)
  );

-- =========================================================================
-- Push notifications: device token registry
-- =========================================================================
-- One row per (devotee, device) — a devotee signed in on two phones gets
-- two rows, both receive the push. `expo_push_token` is globally unique
-- (Expo issues one token per installation, not per account) so re-registering
-- the same device just upserts onto its existing row, including if it moves
-- to a different devotee's account (e.g. shared/reset device).

create table if not exists device_push_tokens (
  id uuid primary key default gen_random_uuid(),
  devotee_id uuid not null references devotees (id) on delete cascade,
  expo_push_token text not null unique,
  platform text not null check (platform in ('ios', 'android', 'web')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists device_push_tokens_devotee_id_idx on device_push_tokens (devotee_id);

alter table device_push_tokens enable row level security;

-- A devotee manages only their own device rows; admin has no special
-- access here (nothing to moderate, this is plumbing, not content).
drop policy if exists device_push_tokens_select on device_push_tokens;
create policy device_push_tokens_select on device_push_tokens
  for select using (devotee_id = auth.uid());

drop policy if exists device_push_tokens_insert on device_push_tokens;
create policy device_push_tokens_insert on device_push_tokens
  for insert with check (devotee_id = auth.uid());

drop policy if exists device_push_tokens_update on device_push_tokens;
create policy device_push_tokens_update on device_push_tokens
  for update using (devotee_id = auth.uid());

drop policy if exists device_push_tokens_delete on device_push_tokens;
create policy device_push_tokens_delete on device_push_tokens
  for delete using (devotee_id = auth.uid());

-- The actual "call the edge function when a darshan is published" trigger
-- lives in supabase/darshan-push.sql, not here — it needs the pg_net
-- extension enabled and the edge function already deployed (it POSTs to
-- it), so it's an opt-in follow-up step, same reasoning as
-- supabase/reminders.sql being separate from schema.sql.
