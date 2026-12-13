-- Push notifications for new Notices, Announcements, Events, Programs and
-- Contact Admin chat messages.
--
-- An AFTER INSERT trigger on each table posts {kind, id} to the send-push
-- edge function (supabase/functions/send-push) through pg_net. Inserts only:
-- editing an item never sends again. The function records every item in
-- push_log first, so one item is pushed at most once even if a call is
-- retried.
--
-- Before running this file:
--   1. Deploy the function:
--        supabase functions deploy send-push --no-verify-jwt
--        supabase secrets set PUSH_SECRET=<a long random string>
--   2. Store the function URL and the same secret in Vault (SQL editor):
--        select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/send-push', 'push_function_url');
--        select vault.create_secret('<the same long random string>', 'push_shared_secret');
-- Until both exist the triggers skip quietly (a warning in the Postgres
-- log); saving a notice, announcement, event, program or message never fails
-- because of a push.

create extension if not exists pg_net;

-- One row per item already pushed. Only the edge function (service role)
-- touches it; RLS on with no policies keeps app users out.
create table if not exists push_log (
  kind text not null,
  item_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (kind, item_id)
);
alter table push_log enable row level security;

create or replace function notify_push()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, vault
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_function_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_shared_secret';
  if v_url is null or v_secret is null then
    raise warning 'push_function_url / push_shared_secret not set in Vault; no push for % %', tg_argv[0], new.id;
    return new;
  end if;

  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    body := jsonb_build_object('kind', tg_argv[0], 'id', new.id)
  );
  return new;
exception when others then
  -- A push problem must never undo the post itself.
  raise warning 'notify_push failed for % %: %', tg_argv[0], new.id, sqlerrm;
  return new;
end;
$$;

drop trigger if exists notifications_push on notifications;
create trigger notifications_push after insert on notifications
  for each row execute function notify_push('notice');

drop trigger if exists announcements_push on announcements;
create trigger announcements_push after insert on announcements
  for each row execute function notify_push('announcement');

drop trigger if exists home_events_push on home_events;
create trigger home_events_push after insert on home_events
  for each row execute function notify_push('event');

drop trigger if exists programs_push on programs;
create trigger programs_push after insert on programs
  for each row execute function notify_push('program');

drop trigger if exists admin_messages_push on admin_messages;
create trigger admin_messages_push after insert on admin_messages
  for each row execute function notify_push('chat');

-- To turn these off later:
--   drop trigger notifications_push on notifications;   (and the others)
