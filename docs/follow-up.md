# Follow-up — manual verification needed

This environment has **no Docker** and **no Supabase CLI**, so the items
below could not be verified here and need to be checked manually once a
real Supabase project (or local Docker-backed Supabase stack) is available.

## Web platform

- **`Alert.alert()` is a hard no-op on web.** Confirmed in
  `react-native-web@0.21.2`'s `dist/exports/Alert/index.js`: `static
  alert() {}` — does nothing at all, not even a `console.warn`. Every
  `Alert.alert(...)` call across this app (apply/save/delete error
  messages, and any future confirm-before-destructive-action dialog built
  the same way) silently vanishes when running via `expo start --web` /
  a browser — no dialog, and for multi-button confirm patterns the
  confirm button's `onPress` (where the actual mutation usually lives)
  never fires either. Native (iOS/Android) is unaffected.
  Added `apps/mobile/src/utils/confirm.ts` (`confirmDestructive`) as the
  first fix — branches to `window.confirm` on web, real `Alert.alert` on
  native — and used it for the new seva delete confirmation. The
  informational (no button choice) `Alert.alert` error toasts elsewhere in
  the app (failed apply/comment/save) are still silently swallowed on web;
  worth sweeping those through a similar cross-platform toast/alert helper
  if the app is going to be used seriously in a browser, not just tested
  there.

## Newest batch — messaging, threading, reminders, onboarding

- **Migrations applied piecemeal via chat, not `schema.sql` directly.** The
  live project got `alter table`/`create table` statements pasted in one at
  a time as features were added (gender, comment threading, admin_messages,
  deadline/completion tracking, the `mark_service_volunteer_completed`
  function, notification targeting). `supabase/schema.sql` itself is fully
  up to date and is what a *fresh* project should run — but if you ever
  rebuild the live project from scratch, use `schema.sql` directly rather
  than replaying old chat messages, and diff the live schema against it
  once to confirm nothing was missed or applied out of order.
  - **Confirmed drift found (2026-08-05), and this is exactly why "Send" did
    nothing on the seva comment box, replies, and admin private messages:**
    live `service_comments` was missing the `parent_comment_id` column
    entirely (every comment/reply insert 42703'd), and `admin_messages` was
    never created on the live DB at all (every insert/select 404'd with
    PGRST205). Both failed silently because none of the three "Send"
    mutations had an `onError` handler — fixed that too (now shows an
    `Alert`, matching the existing `handleApply` pattern). Fix migration:
    `supabase/migrations/2026-08-05-fix-comments-and-admin-messages.sql` —
    **applied to the live project on 2026-08-05, confirmed via REST probe.**
  - **Second instance of the same drift, found the same day: `devotees`
    was missing the `gender` column entirely.** This is exactly why "Save
    changes" on the profile page did nothing — `handleSave` always includes
    `gender` in the update payload (it's required just to enable the Save
    button), so *every* save failed with 42703, not just gender edits. It
    also means `fetchOrCreateDevotee`'s PGRST204 retry-and-drop fallback has
    been silently discarding gender on every sign-up so far — nobody's
    gender has actually persisted yet, even though the signup/login form
    collects it. Fix migration:
    `supabase/migrations/2026-08-05-add-devotees-gender-column.sql` —
    **applied to the live project on 2026-08-05, confirmed via REST probe.**
  - **Third instance, same day: the `avatars` storage bucket was never
    created on the live project.** This is why "Tap to change photo" did
    nothing — `uploadAvatar()` always failed with "Bucket not found" before
    it ever reached the devotees row update. Also fixed a related bug while
    in there: `handlePickAvatar` (`apps/mobile/src/app/(drawer)/profile.tsx`)
    called `updateDevotee.mutate(...)` fire-and-forget after the upload, so
    even once the bucket exists, a failed *row* update (as opposed to a
    failed upload) would still fail silently — changed to `mutateAsync` so
    it's caught by the existing try/catch. Fix migration:
    `supabase/migrations/2026-08-05-create-avatars-bucket.sql` —
    **applied to the live project on 2026-08-05, confirmed via REST probe.**
  - **Fourth and fifth instances, same day: `services.deadline` and all
    five completion/reminder columns on `service_volunteers`
    (`completed_at`, `reminder_24h_sent`, `reminder_12h_sent`,
    `reminder_5h_sent`, `reminder_1h_sent`) were missing from the live DB.**
    This is why "Create seva" did nothing — the create form always sends
    `deadline` (null when left blank), so every insert 42703'd, same
    "always-included field breaks the whole write" shape as the
    `devotees.gender` bug. While checking the rest of that "deadline/
    completion tracking" batch (named explicitly above as one of the
    piecemeal-applied features), found `service_volunteers` never got its
    completion columns either — meaning "Mark as completed" and the
    `pg_cron` reminder job (`supabase/reminders.sql`) cannot have been
    working on the live project at all. Also widened `useCreateService`'s
    input type (`packages/api/src/queries/services.ts`) to include
    `deadline` — it was typed to exclude it even though the form always
    sent it, which happened to still typecheck since TS doesn't do excess-
    property checks through a named variable. Fix migrations:
    `supabase/migrations/2026-08-05-add-services-deadline-column.sql` and
    `supabase/migrations/2026-08-05-add-service-volunteers-completion-columns.sql`
    — not yet confirmed applied as of writing. Given **five** things have
    now drifted this way across three tables plus one storage bucket, this
    really is worth a full diff of the live project against `schema.sql`
    rather than continuing to find the rest one broken button at a time.
- **RLS on the new/changed tables/policies is unverified against a real
  session**: `admin_messages` (devotee-vs-admin visibility), the tightened
  `notifications_select` policy (targeted reminders only visible to their
  recipient + admins), and `mark_service_volunteer_completed()` (a devotee
  can only complete their *own* row — confirm the function actually
  rejects someone else's `volunteer_id`).
- **pg_cron reminders (`supabase/reminders.sql`) are completely untested.**
  This needs the `pg_cron` extension enabled in your project (Dashboard →
  Database → Extensions) before running that file. Once enabled, verify:
  the function actually fires at each of the 24h/12h/5h/1h windows (not
  just once), the `reminder_*_sent` flags correctly prevent duplicates, and
  "Mark as completed" actually stops further reminders for that devotee.
  The 15-minute cron interval means reminders land "about" that many hours
  out, not to the minute.
- **Onboarding gate**: first-time Google sign-in should prefill name from
  the Google profile but still require picking a gender before the app
  unlocks — untested against a real Google OAuth session (that's still not
  configured; see the Auth section below).
- **Comment "Message privately" button** only appears when a comment's
  author has `is_admin = true` — worth a real check that a non-admin
  devotee's comment never shows it.

## Database

- **`supabase/schema.sql` applying cleanly against real Postgres.** Written
  and reviewed carefully, but never run against a live Postgres instance
  (`supabase db reset` isn't runnable without Docker/the Supabase CLI here).
  Apply it against a fresh project and confirm all 8 tables, the
  `is_admin()` function, every RLS policy, and all 5 indexes are created
  without error.
- **RLS policy behavior under real `auth.uid()` sessions** — specifically:
  - `is_admin()` bypass actually grants admins unrestricted access on every
    table (devotees, services, service_volunteers, service_comments,
    classes, yatras, notifications, notification_comments).
  - `service_comments` enrollment gating: a devotee with no
    `service_volunteers` row for a service cannot read or insert comments
    on it; one with any row (confirmed/pending/rejected) can.
  - `notification_comments` is open to any authenticated devotee regardless
    of enrollment, as intended (the public Q&A channel).
  - The `notifications` CHECK constraint (`service_id`/`yatra_id` mutually
    exclusive) actually rejects a row with both set.
- **Fixed 2026-08-06 — capacity check was silently broken by RLS, not just
  racy.** The old apply mutation counted confirmed `service_volunteers` rows
  as a plain client-side query, run with the *applying devotee's own*
  session. `service_volunteers_select` only lets a non-admin see their own
  rows, so that count could never see other devotees' confirmed rows — it
  always read 0 for a first-time applicant, so every applicant landed as
  "confirmed" regardless of capacity. Reported symptom: created a
  capacity-1 seva, applied as one devotee (confirmed), applied as a second
  devotee and it also showed confirmed instead of going to
  "pending"/admin-approval.
  Fixed by moving the check+insert into a new `apply_to_service()`
  SECURITY DEFINER RPC (`supabase/migrations/2026-08-06-fix-service-capacity-check-rls-bug.sql`,
  mirrored in `schema.sql`) that locks the `services` row for the duration,
  which also closes the count-then-insert race that used to be called out
  here as an accepted gap. **Needs the migration run against the live
  project** (same manual-apply situation as the rest of this doc) before
  the fix takes effect — until then the old broken behavior persists on the
  live DB even though the client code has changed.

## Auth

- **Google OAuth end-to-end.** `signInWithGoogle` in
  `packages/api/src/queries/auth.ts` used to just call
  `supabase.auth.signInWithOAuth({ provider: "google" })` and stop — that
  call only returns a URL, it doesn't open anything, so on native it did
  nothing visible (no browser, no account picker). Fixed: it now opens the
  URL with `expo-web-browser`'s `openAuthSessionAsync`, and the client
  (`packages/api/src/client.ts`) is on `flowType: "pkce"` so the redirect
  back carries a `?code=` that gets exchanged via
  `supabase.auth.exchangeCodeForSession`. Still needs, on the Supabase side:
  a configured Google OAuth provider (client ID/secret) and the Expo app's
  `scheme` (`space-kharagpur`, set in `apps/mobile/app.json`) — i.e.
  `space-kharagpur://` — registered as an allowed redirect URL. Untested
  end-to-end here since it requires live provider credentials.
- Confirm a first-time Google sign-in actually gets a corresponding
  `devotees` row created (there's no trigger wired up yet — check whether
  one is needed, or whether devotee rows are expected to be seeded/synced
  from the existing AppSheet data instead).

## Scheduled notifications

- `notifications.send_at` and the compose screen's "Schedule" toggle only
  set the column — there is no pg_cron job or Edge Function that actually
  delivers a notification at `send_at`. Out of scope for this pass per the
  plan; needs a follow-up pass to wire up real execution (and, separately,
  FCM push delivery — also out of scope).

## YouTube sync (Classes)

The Classes screen's Videos and Audio tabs fill themselves from the
YouTube channel via the `sync-youtube` edge function. Nothing about it
could be exercised here (no Supabase CLI, no API key), so all of the
below is untested and needs a real run-through:

1. **Apply the migration** —
   `supabase/migrations/2026-08-10-add-youtube-sync.sql` in the SQL editor.
   It's `if not exists`/`if exists` throughout and safe to re-run, but note
   it does `alter table audio_tracks alter column storage_path drop not
   null`; existing uploaded tracks are unaffected.
2. **Get a YouTube Data API v3 key** — Google Cloud console → new (or
   existing) project → enable "YouTube Data API v3" → Credentials → API
   key. Restrict it to that one API. Also grab the channel's `UC...` id
   (the `@SPACE_KHARAGPUR` handle is *not* it — the channel page's
   `/channel/UC...` URL, or the API's `channels?forHandle=` lookup, is)
   and the `PL...` id of whichever playlist should feed the Audio tab.
3. **Set the secrets and deploy** —
   `supabase secrets set YOUTUBE_API_KEY=... YOUTUBE_CHANNEL_ID=UC... YOUTUBE_AUDIO_PLAYLIST_ID=PL...`
   then `supabase functions deploy sync-youtube`. Leaving
   `YOUTUBE_AUDIO_PLAYLIST_ID` unset is supported — video sync only.
4. **Run it** — as an admin in the app: **Classes → Videos → Sync now**.
   There is no schedule. pg_cron, pg_net and the Vault secrets are no
   longer part of this feature at all (`supabase/youtube-sync.sql` was
   deleted); if that file was ever applied to the live project, run
   `select cron.unschedule('run-youtube-sync');` to take the old job out.
5. **Check `youtube_sync_state`** after the first run: `last_status`
   should be `ok`, `uploads_playlist_id` filled in, `videos_added` equal to
   however many videos the first backfill pulled. `last_error` is where a
   bad key or channel id will show up. The function still returns 200 on
   failure — `invoke()` turns a non-2xx into a thrown error with no body,
   which would cost the admin the one thing they need, the reason — but the
   app now reads `ok: false` off the payload and shows the message.

Known limits worth deciding on later:

- **The app is only as current as the last admin tap.** That is the whole
  trade of the admin-tap-only model (decision 2 of
  `docs/video-reader-plan.md`): nothing is scheduled, so a video uploaded on
  Tuesday is not in the app until someone taps on Wednesday. The Video tab
  shows how stale it is, and no notification goes out in between either.
- **Delete on a synced item hides rather than deletes it** (`hidden = true`),
  because the video is still on the channel and the next sync would
  re-insert a truly deleted row. Nothing in the app un-hides one — that's a
  SQL update (`update classes set hidden = false where id = ...`) for now.
- **Synced audio plays through the YouTube embed**, not expo-audio: there's
  no file in the storage bucket to stream. That means no Now Playing bar
  and no playback continuing after leaving the screen for those tracks,
  unlike uploaded audio. Real background audio would need the tracks
  uploaded as files, not linked.

## Video reader plan — what has been built (2026-08-12)

Work order items 2-10 of `docs/video-reader-plan.md` are implemented and
typecheck. **None of it has been run against a device or a live database.**
Read the plan for the reasoning; this is only what changed and what is
still owed.

Three migrations have to be run, in this order, in the Dashboard SQL editor:

1. `supabase/migrations/2026-08-12-video-metadata.sql`
2. `supabase/migrations/2026-08-12-video-search.sql`
3. `supabase/migrations/2026-08-12-video-removed-at.sql`

Then redeploy the function: `supabase functions deploy sync-youtube`. Each
migration ends with its own verification queries — run them rather than
trusting a green result, per the truncation history above.

What changed, briefly:

- **Sync runs only from an admin's "Sync now" tap.** `useYoutubeSyncOnMount`
  and `supabase/youtube-sync.sql` are deleted. Every playlist is now walked
  to exhaustion, so the first tap is the full backfill.
- **`videos.list` metadata** on every synced row: duration, description,
  thumbnail, view count, publish time, Shorts flag, parsed chapters.
- **The write path is an upsert keyed on the primary key**, not on
  `youtube_id` as the plan assumed — PostgREST can't infer the partial
  unique index that would need. It writes the whole row, which is why the
  sync now reads back `hidden`, `position`, `created_by`, `notified` and
  `chapters_manual` and passes them through untouched.
- **`updated_at` is still never stamped by the sync.** It now writes to
  nearly every row on every run (view counts move), so this is the single
  line most worth not breaking: equality with `created_at` is the "no human
  has edited this" test.
- **The Video section keeps the app's peach canvas.** It was built dark per
  decision 9 of the plan and then reverted on 2026-08-12 at the user's
  instruction — one app, one canvas. `videoColors` survives as a named
  group in `packages/ui/src/theme.ts` but now holds the app's own values;
  `videoTypography` (Barlow Condensed headers, IBM Plex Mono numbers) is
  what the dark draft left behind, and is unchanged. `playerColors` is the
  one light-on-dark group left, for chrome drawn over video frames — the
  player's controls and the duration chip on a thumbnail.
- **Search, chapter editor, class push, removed-video reconciliation** —
  all as specified in the plan.

- **The custom player** (`components/classes/VideoPlayer.tsx`) replaces the
  bare embed on the class detail screen: chapter-segmented scrubber, ±10s
  double-tap with a ripple, swipe-down dismiss, speed, mute, feature-
  detected captions, chrome that hides after 2.8s of playing, and resume
  from AsyncStorage. Web keeps the bare `<iframe>` (`VideoPlayer.web.tsx`),
  which settles open item 4 of the plan the way it recommended.

Still owed:

- **Item 7, the bridge prototype, has still not been run — and item 8 was
  built anyway.** The plan gates the player on that measurement, and the
  gate has not been satisfied; the route is `/classes/video/bridge-test`
  and it is throwaway. Run it on a real mid-range Android and read its p95
  gap and worst gap. **If 250ms polling does not hold, the fallback is
  small on purpose**: set `controls: 1` in
  `components/classes/player/bridgeHtml.ts` and stop rendering the chrome
  overlay in `VideoPlayer.tsx`. Playback, resume and chapters all survive
  that change; only the custom surface goes.
- **Nothing about the player has been run at all** — not the bridge, not
  the gestures, not resume. `expo lint` cannot run in this repo either (no
  ESLint config, and its auto-install dies on `ERR_PNPM_UNEXPECTED_STORE`),
  so typecheck is the only check that has passed.
- **Push has never fired.** The guards against a history-wide storm are
  belt and braces (`update classes set notified = true` in the migration,
  plus the backfill skip in the function), but the first real run is still
  worth watching with one device rather than assuming.

## Home redesign — what still needs real content

The home screen and design tokens were rebuilt around the peach/bronze/coral
language (see `packages/ui/src/theme.ts` and `apps/mobile/src/components/home/`).
Five sections ship against placeholder constants in
`apps/mobile/src/constants/home.ts`, all grouped under a "Placeholder
content" banner comment there:

- `ANNOUNCEMENTS` — poster carousel. Wants an `announcements` table
  (image path in a storage bucket, optional link, publish window).
- `DARSHAN_STATUS` — the "Darshan is Open Now!" banner is a fixed string.
  The real one reads today's aarti timings and works out the next open or
  close from the clock; there's no timings table yet.
- `PROGRAMS_BANNER` — needs a notion of the devotee's locality.
- `EVENTS` — could be its own table or folded into `yatras`.
- `TEMPLE_360` — needs a real panorama URL, and ideally an in-app viewer;
  it currently opens the link in the browser.

Also outstanding on that screen:

- **`SOCIAL_LINKS` is down to YouTube and WhatsApp,** the two real channels.
  The Facebook, Instagram, X and Telegram rows pointed at each service's
  homepage rather than a verified handle and were removed; add one back only
  with a URL that is actually ours.
- **No like count on the darshan hero.** `darshan_favorites` is scoped by
  RLS to `devotee_id = auth.uid()`, so a client cannot count everyone's
  favorites. A public count needs either a security-definer function
  returning counts per darshan, or a denormalized `favorite_count` column
  maintained by a trigger. The heart itself is real — it reflects and
  toggles the viewer's own favorite.
- **`spacing.huge` is now 96, not 64,** and is explicitly the
  "bottom padding for a scrolling screen" token. Every screen that scrolls
  needs it on its content container.
- **The bottom tab bar was removed.** It briefly existed as a custom overlay
  (Home / Media / Search / Community / Temple) rendered by
  `(drawer)/_layout.tsx`, along with a client-side search screen behind its
  floating center button. Both are gone — the drawer is the only navigation.
  If a bar comes back, the open question at the time was whether to keep it
  as an overlay driven by `usePathname()` or restructure the routes into a
  real `(tabs)` group, which is what per-tab back stacks would require.
- **`expo export --platform web` fails in this environment** with
  `readlink EINVAL` on `node_modules/.pnpm/expo-wallpaper@file+...`, i.e.
  the local `modules/expo-wallpaper` package's symlink under OneDrive. It's
  unrelated to the redesign (nothing in it touches that module) but it does
  mean the redesign has only been typechecked here, never bundled — run it
  on a device before trusting the layout.

## Environment / tooling notes for next time

- `corepack enable` fails with `EPERM` writing shims into
  `C:\Program Files\nodejs` (not writable without admin). Installing pnpm
  via `npm install -g pnpm@11.18.0` instead worked fine, since npm's global
  prefix (`C:\Users\<user>\AppData\Roaming\npm`) is user-writable and
  already on `PATH`.
- Verified in this environment: `pnpm install` at the repo root, and
  `pnpm turbo run typecheck` across `@space-kharagpur/api`,
  `@space-kharagpur/ui`, and `mobile` — all pass.
- Verified: `pnpm --filter apps/mobile exec expo start --web` boots Metro
  and serves the app; `/`, `/login`, and `/seva` all return HTTP 200 and the
  entry bundle downloads cleanly. No browser automation tool was available
  in this environment, so the rendered UI itself (not just route resolution
  and bundle status) hasn't been visually confirmed — worth a quick manual
  check in an actual browser.
- Three real bugs were caught and fixed during this verification pass, all
  now reflected in the code (not just worked around):
  1. **supabase-js typed client silently degraded to `never`.** The
     `Database` type in `packages/api/src/types.ts` used `interface` for
     the row types; interfaces have no implicit index signature and so
     don't satisfy `Record<string, unknown>`, which is what
     `GenericTable`/`GenericSchema` (from `@supabase/postgrest-js`)
     require. TypeScript silently fell back to `never` for every table
     instead of erroring clearly. Fixed by switching all entity types to
     `type` aliases and adding `Relationships`/`Views`/`Functions`/`Enums`/
     `CompositeTypes` to match the required shape.
  2. **`createClient()` throws synchronously on an empty URL.** With no
     `.env`, `packages/api/src/client.ts` was passing `""` for the
     Supabase URL, which crashes at *import* time (before any screen, even
     the login screen, can render) rather than failing gracefully per
     request. Fixed by falling back to a syntactically-valid placeholder
     URL/key so the client always constructs; real calls still fail
     normally at call time and are handled as ordinary query/mutation
     errors.
  3. **`metro.config.js`'s `disableHierarchicalLookup: true` broke pnpm
     resolution.** That option (plus manual `nodeModulesPaths`) is a
     Yarn/npm-hoisted-monorepo pattern; pnpm keeps each package's deps in
     its own nested, symlinked `node_modules`, and hierarchical lookup is
     exactly what lets Metro walk up to find them. With it disabled,
     `@expo/metro-runtime` couldn't resolve its own `@expo/log-box`
     dependency. Expo SDK 52+'s `expo/metro-config` has built-in pnpm
     monorepo support already, so the fix was to delete the override and
     keep only `watchFolders`.
  4. **No route resolved to `/`.** The `(tabs)` group had no `index.tsx`,
     so exactly `/` 404'd (not an auth issue — the route plain didn't
     exist). Added `apps/mobile/src/app/(tabs)/index.tsx` that redirects to
     `/seva`, registered with `href: null` in the tabs layout so it doesn't
     show up as its own tab button.

## Video section rebuild (2026-08-12) — migration status unconfirmed

`supabase/migrations/2026-08-12-video-sections.sql` was never run from this
environment (still no Supabase CLI here). A later session recorded that the
user applied it in the Dashboard; this file was not updated at the time, so
one of the two is stale. **Settle it before trusting either**, since it
gates everything in `docs/video-reader-plan.md`:

```sql
select table_name, column_name
from information_schema.columns
where table_schema = 'public'
  and (table_name = 'class_sections'
       or (table_name = 'classes' and column_name in ('category', 'section_id')))
order by table_name, column_name;

select proname from pg_proc where proname = 'class_section_overview';

select last_status, last_error, last_run_at, last_success_at, videos_added
from youtube_sync_state where id = 1;
```

Until it is applied, the Video tab will error: it selects `class_sections`,
`classes.category` / `section_id`, and the `class_section_overview()`
function.

What it does, in order: creates `class_sections`; adds
`category`/`section_id`/`position`/`updated_at` to `classes`; backfills the
old free-text `classes.tag` into real sections (exact name match only —
"Bhagavad Gita" and "Srimad Bhagavatam" map to their categories, everything
else lands in `other`); **drops `classes.tag`**; makes `classes` writes
admin-only; adds `class_section_overview()`.

Check the backfill looked right before considering it done:

```sql
select category, name, position from class_sections order by category, position;
select count(*) from classes where section_id is null;   -- the "Unsorted" bucket
```

The edge function has to be redeployed alongside it — the old build still
inserts a `tag` column that no longer exists:

```
supabase functions deploy sync-youtube
```

Playlist-to-section mapping is admin-configurable in the app (Classes →
Videos → + New section → YouTube playlist field); see
`docs/youtube-setup.md`.
