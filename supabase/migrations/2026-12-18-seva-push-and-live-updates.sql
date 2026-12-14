-- 1. Push notifications for new Seva and Daily Seva.
-- 2. Live updates: every change to app content is announced over Supabase
--    Realtime, so open apps refresh within about a second.
--
-- Run after 2026-12-16-push-notifications.sql (it needs notify_push, the
-- Vault secrets and push_log from there). Then redeploy the edge function,
-- which learns the two new kinds:
--   supabase functions deploy send-push --no-verify-jwt
-- Safe to run more than once.

-- =========================================================================
-- 1. Seva and Daily Seva pushes
-- =========================================================================
-- Services and daily sevas have no draft state: a row exists only once the
-- admin presses Create/Publish. So AFTER INSERT is "published", and edits
-- (UPDATE) never send anything.
--
-- notify_push now also passes the signed-in user who made the change
-- (`actor`), so the author isn't notified about their own post even on
-- tables without a created_by column (services).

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
    body := jsonb_build_object('kind', tg_argv[0], 'id', new.id, 'actor', auth.uid())
  );
  return new;
exception when others then
  -- A push problem must never undo the post itself.
  raise warning 'notify_push failed for % %: %', tg_argv[0], new.id, sqlerrm;
  return new;
end;
$$;

drop trigger if exists services_push on services;
create trigger services_push after insert on services
  for each row execute function notify_push('seva');

drop trigger if exists daily_sevas_push on daily_sevas;
create trigger daily_sevas_push after insert on daily_sevas
  for each row execute function notify_push('daily_seva');

-- =========================================================================
-- 2. Live updates
-- =========================================================================
-- One statement-level trigger per table sends a Realtime broadcast on the
-- public topic 'live-updates' with just {table, op}. The app
-- (useLiveUpdates in packages/api) listens and refetches whatever it shows
-- from that table. No row data is broadcast, so nothing private leaks and
-- RLS still decides what each refetch returns. Using a broadcast rather
-- than postgres_changes means a change reaches every phone even when the
-- reader can't see the row itself (e.g. another devotee's Daily Seva
-- booking changing the free-slot count).

create or replace function broadcast_live_change()
returns trigger
language plpgsql
security definer
set search_path = public, realtime
as $$
begin
  perform realtime.send(
    jsonb_build_object('table', tg_table_name, 'op', tg_op),
    'change',
    'live-updates',
    false
  );
  return null;
exception when others then
  -- Live refresh is a nicety; never fail the write because of it.
  raise warning 'broadcast_live_change failed for %: %', tg_table_name, sqlerrm;
  return null;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'services', 'service_volunteers', 'service_comments',
    'daily_sevas', 'daily_seva_bookings',
    'classes', 'class_sections', 'audio_folders', 'audio_tracks',
    'darshans',
    'notifications', 'notification_comments',
    'announcements', 'home_events', 'programs',
    'events', 'forms', 'app_settings', 'seva_types', 'event_seva',
    'registrations', 'check_ins',
    'yatras', 'vaishnava_events'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists %I on public.%I', t || '_live', t);
      execute format(
        'create trigger %I after insert or update or delete on public.%I
           for each statement execute function broadcast_live_change()',
        t || '_live', t
      );
    end if;
  end loop;
end $$;

-- Check: should list every table above that exists.
--   select event_object_table from information_schema.triggers
--   where trigger_name like '%\_live' group by 1 order by 1;
-- To turn live updates off: drop trigger <table>_live on <table>;
