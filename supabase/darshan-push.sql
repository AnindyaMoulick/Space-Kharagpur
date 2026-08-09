-- Push notification on new Darshan — fires the "send-darshan-push" edge
-- function (supabase/functions/send-darshan-push/) whenever a darshans row
-- transitions into is_published = true, which then fans the actual Expo
-- Push sends out to every devotee with darshan_notifications_enabled and a
-- registered device.
--
-- NOT applied by schema.sql, and deliberately NOT bundled into
-- 2026-08-07-add-deity-darshan.sql — this needs three things to exist
-- first, in this order:
--   1. the pg_net extension enabled (Dashboard → Database → Extensions →
--      "pg_net"), same per-project opt-in as pg_cron (see
--      supabase/reminders.sql);
--   2. the edge function deployed (`supabase functions deploy
--      send-darshan-push`) — this trigger POSTs to its URL, so it 404s
--      harmlessly (pg_net logs the failure, the darshans write itself is
--      unaffected either way) until the function exists;
--   3. two Vault secrets set (SQL editor):
--        select vault.create_secret(
--          'https://<project-ref>.functions.supabase.co/send-darshan-push',
--          'darshan_push_function_url'
--        );
--        select vault.create_secret(
--          '<a long random string, same value the edge function has as DARSHAN_PUSH_SECRET>',
--          'darshan_push_shared_secret'
--        );
--      The shared secret is a lightweight substitute for verifying a real
--      JWT on the edge function side (it's invoked by pg_net, not a signed-
--      in client) — the function just checks the header matches.
--
-- Run this file only after all three are in place.

create or replace function notify_darshan_published()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, vault
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'darshan_push_function_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'darshan_push_shared_secret';

  if v_url is null then
    -- Secrets not configured yet — no-op rather than blocking the publish
    -- itself. Check the Postgres logs if pushes aren't going out.
    raise warning 'darshan_push_function_url not set in Vault; skipping push for darshan %', new.id;
    return new;
  end if;

  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-darshan-push-secret', v_secret),
    body := jsonb_build_object('darshan_id', new.id)
  );

  return new;
end;
$$;

drop trigger if exists darshans_notify_on_publish on darshans;
-- OLD is the all-null row on INSERT (not a SQL error to reference it —
-- see the Postgres trigger docs on combined INSERT/UPDATE triggers), so
-- `is distinct from true` correctly fires for both "created already
-- published" and "existing row flipped to published", but not for a
-- caption/title edit on an already-published row.
create trigger darshans_notify_on_publish
  after insert or update on darshans
  for each row
  when (new.is_published = true and old.is_published is distinct from true)
  execute function notify_darshan_published();

-- To stop/remove later:
--   drop trigger darshans_notify_on_publish on darshans;
--   drop function notify_darshan_published();
