-- Schedules supabase/functions/sync-youtube-classes to run every 15
-- minutes, so a class published on YouTube reaches the app within about a
-- quarter of an hour without anyone touching the admin screens.
--
-- This is NOT applied by schema.sql, for the same reason
-- supabase/reminders.sql is not: it needs two per-project opt-in
-- extensions. Enable both first, in Dashboard -> Database -> Extensions:
--
--   pg_cron   the schedule itself
--   pg_net    lets Postgres make the outbound HTTP call to the function
--
-- Order of operations for a first-time setup:
--
--   1. Apply supabase/migrations/2026-08-09-add-youtube-class-sync.sql
--   2. Deploy the edge function
--   3. Set the YOUTUBE_API_KEY secret on the function
--   4. Set the channel:  update youtube_sync_state set channel_id = '@yourchannel';
--   5. Run this file
--
-- ==========================================================================
-- SECURITY NOTE — please read before running step 1 below
-- ==========================================================================
-- The scheduled job authenticates to the edge function as the service
-- role, which bypasses row level security entirely. That key must not be
-- written into this file, into a table, or into the cron command text
-- (cron.job.command is world-readable to anyone who can query the cron
-- schema). It is stored once in Supabase Vault, which keeps it encrypted
-- at rest, and read back only at the moment the job fires.
--
-- Run step 1 as its own statement, replace the placeholder with the real
-- key, and do not commit the edited version of this file to git.
-- ==========================================================================

-- Step 1 — store the service role key in Vault. Run once.
-- Find the key in Dashboard -> Project Settings -> API -> service_role.
select vault.create_secret(
  'PASTE_SERVICE_ROLE_KEY_HERE',
  'service_role_key',
  'Used by the sync-youtube-classes cron job to call the edge function'
);

-- Step 2 — schedule the job. Replace <PROJECT_REF> with the project ref
-- (it is in CLAUDE.md, and in the dashboard URL).
select cron.schedule(
  'sync-youtube-classes',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/sync-youtube-classes',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (
        select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key'
      )
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $$
);

-- Checking on it later:
--
--   -- is the schedule there, and did the last runs succeed?
--   select jobid, jobname, schedule, active from cron.job;
--   select status, return_message, start_time
--   from cron.job_run_details
--   where jobid = (select jobid from cron.job where jobname = 'sync-youtube-classes')
--   order by start_time desc limit 10;
--
--   -- what did the sync itself think happened? (this is also what the
--   -- admin Classes screen shows)
--   select channel_id, last_run_at, last_success_at, last_inserted_count, last_error
--   from youtube_sync_state;
--
-- To stop or reschedule:
--   select cron.unschedule('sync-youtube-classes');
