-- Replies on Notices/Announcements never saved.
--
-- The app sends parent_comment_id with every comment and reply, but the live
-- notification_comments table never got that column (schema.sql has it; the
-- 2026-08-05 fix only added it to service_comments). PostgREST rejected every
-- insert with 42703 / PGRST204, so no reply has been stored since August.
-- Safe to run more than once.

alter table notification_comments
  add column if not exists parent_comment_id uuid references notification_comments (id) on delete cascade;

create index if not exists notification_comments_parent_comment_id_idx
  on notification_comments (parent_comment_id);

-- Make the API see the new column straight away.
notify pgrst, 'reload schema';
