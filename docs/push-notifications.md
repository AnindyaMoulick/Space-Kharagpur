# Push notifications

A push goes out when an admin creates a Seva, Daily Seva, Notice,
Announcement, Event or Program, and for Contact Admin chat messages. The app never sends a push
itself; the database does it.

## How it works

1. **App** (`apps/mobile/src/hooks/usePushNotifications.ts`). After sign-in it:
   - creates the Android channel `temple-updates` ("Temple Updates", high
     importance, sound);
   - shows a one-line explanation, then asks for permission (Android 13+
     POST_NOTIFICATIONS, iOS);
   - saves the device's Expo push token in `device_push_tokens`, and saves
     it again whenever the token changes.

   Sign-out deletes this device's token (`signOut` in `packages/api`).
2. **Database** (`supabase/migrations/2026-12-16-push-notifications.sql`).
   An AFTER INSERT trigger on `notifications`, `announcements`,
   `home_events`, `programs` and `admin_messages` posts `{kind, id}` to the
   edge function through pg_net. The trigger fires on insert only, so edits
   don't notify.
3. **Edge function** (`supabase/functions/send-push`). It:
   - records the item in `push_log`, so each item is pushed at most once;
   - builds the message;
   - sends through Expo's push service, which uses FCM on Android and APNs on iOS;
   - deletes tokens Expo reports as `DeviceNotRegistered`.

| Item | Title | Body | Who | Tap opens |
|---|---|---|---|---|
| Notice | New Notice | first line | everyone (or the one recipient of a personal notice) | that notice |
| Announcement | New Announcement | title – text preview; poster as big picture | everyone | full poster (or Announcements) |
| Event | New Event: {title} | date, time – short description; image | everyone | event detail |
| Program | New Announcement | {title} – Every Sunday, 6:30 PM · venue | everyone | Programs |
| Seva | New Seva Added | {title} – details preview | everyone | that Seva |
| Daily Seva | Today's Daily Seva | {title} – date, time | everyone | Daily Seva on that day |
| Chat, devotee writes | New message from {name} | preview | admins | that conversation |
| Chat, admin replies | Reply from Temple Admin | preview | that devotee only | their conversation |

Rules for who receives a push:
- The author is never notified.
- Removed devotees are skipped.
- A Notice with a future "send at" time sends no push, because nothing delivers scheduled notices yet.

## One-time setup

1. **FCM credentials for Android.** In the Firebase console, go to Project
   settings → Service accounts and generate a private key. Upload it with
   `eas credentials` (Android → production/preview → Google Service Account
   → FCM V1). Expo's dashboard shows it under Credentials → Service
   credentials. Without it, no push reaches Android.
2. **Edge function.** Install the Supabase CLI and run `supabase login`. Then:
   ```sh
   supabase link --project-ref <project-ref>
   supabase functions deploy send-push --no-verify-jwt
   supabase secrets set PUSH_SECRET=<long random string>
   ```
3. **Vault secrets.** In the SQL editor:
   ```sql
   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/send-push', 'push_function_url');
   select vault.create_secret('<same long random string>', 'push_shared_secret');
   ```
4. **Triggers.** Run `supabase/migrations/2026-12-16-push-notifications.sql` in the SQL editor.

If pushes don't arrive, check these logs:
- Edge Functions → send-push → Logs.
- Database → Logs, for warnings from `notify_push`.
- `select * from net._http_response order by created desc limit 20;` for the trigger's HTTP calls.

## Phones that hold notifications back

Xiaomi/Redmi/POCO (MIUI/HyperOS), Oppo, Realme, Vivo and similar phones can
delay or drop notifications for apps they've put to sleep. Settings shows
these phones a one-time tip: turn on Autostart and set the battery saver to
"No restrictions". When notifications are off, Settings also shows a "Turn on
notifications" banner.

## Live updates

`supabase/migrations/2026-12-18-seva-push-and-live-updates.sql` adds a
statement-level trigger on every content table that sends a Realtime
broadcast `{table, op}` on the public topic `live-updates`. The app
(`useLiveUpdates` in `packages/api`) refetches whatever shows that table, so
admin changes appear on every phone within about a second. Screens also
refetch when the app returns from the background, when a push arrives, and
on pull-to-refresh. The same migration adds the Seva and Daily Seva push
triggers; redeploy `send-push` after running it.
