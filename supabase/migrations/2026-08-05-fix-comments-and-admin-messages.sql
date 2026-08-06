-- Fixes schema drift found while diagnosing "Send does nothing" on the seva
-- comment box, comment replies, and admin private messages. Live DB (project
-- mfpapqhrgjiedmhtjjgy) was missing these relative to supabase/schema.sql —
-- see docs/follow-up.md, "Migrations applied piecemeal via chat, not
-- schema.sql directly."
--
-- Confirmed via anon-key REST probes (2026-08-05):
--   - service_comments insert failed: 42703 "column
--     service_comments.parent_comment_id does not exist" — every comment
--     AND every reply insert this, since the client always sends that field.
--   - admin_messages select/insert failed: PGRST205 "Could not find the
--     table 'public.admin_messages' in the schema cache" — the table was
--     never created on the live DB at all.
--
-- Run this once in the Supabase SQL editor for the live project.

alter table service_comments
  add column if not exists parent_comment_id uuid references service_comments (id) on delete cascade;

create index if not exists service_comments_parent_comment_id_idx
  on service_comments (parent_comment_id);

create table if not exists admin_messages (
  id uuid primary key default gen_random_uuid(),
  devotee_id uuid not null references devotees (id) on delete cascade,
  sender_id uuid not null references devotees (id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now()
);

alter table admin_messages enable row level security;

drop policy if exists admin_messages_select on admin_messages;
create policy admin_messages_select on admin_messages
  for select using (is_admin() or devotee_id = auth.uid());

drop policy if exists admin_messages_insert on admin_messages;
create policy admin_messages_insert on admin_messages
  for insert with check (
    sender_id = auth.uid()
    and (is_admin() or devotee_id = auth.uid())
  );

create index if not exists admin_messages_devotee_id_idx on admin_messages (devotee_id);
