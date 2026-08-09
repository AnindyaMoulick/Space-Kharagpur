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

## Security audit (2026-08-09)

Whole-app review of `packages/api/src`, `supabase/`, the WebView/iframe
players, and the live project's actual policies, grants, buckets and
Supabase advisors. Findings that are now fixed in the repo are in
`supabase/migrations/2026-08-09-fix-privilege-escalation-and-rls-gaps.sql`
(and mirrored into `schema.sql`); the rest are listed below as open.

**Fixed in that migration — applied to the live project on 2026-08-09**
(as `fix_privilege_escalation_and_rls_gaps`, plus a follow-up
`revoke_rpc_execute_from_anon`, and verified afterwards; see the end of
this section):

1. **Any signed-in devotee could make themselves an admin** —
   `devotees_update` had no `WITH CHECK`, so Postgres reused `USING`, and
   "my own row" stays true while `is_admin` flips to true. `authenticated`
   also held table-wide UPDATE on the `is_admin` column. Reproduced against
   the live DB inside a `DO` block that always raises (so the write rolled
   back): `rows_updated=1, is_admin_after=t`. Over the API that is a single
   `PATCH /rest/v1/devotees?id=eq.<own-uid>` with `{"is_admin": true}`.
2. **Same escalation at sign-up** via `devotees_insert`, which the client
   performs itself (`fetchOrCreateDevotee`).
3. **Seva capacity and the closed-seva rule could be skipped** by inserting
   a `service_volunteers` row directly with `status: 'confirmed'` instead of
   calling `apply_to_service()`.
4. **`service_confirmed_count()` was callable by `anon`** — Postgres grants
   EXECUTE to PUBLIC on every new function, so the `grant ... to
   authenticated` next to each one never narrowed anything.

Both fix layers (the `WITH CHECK`, and the withdrawn column grant) were
verified independently against the live project in rolled-back `DO` blocks:
each blocks the escalation on its own, and normal profile edits, directory
reads, admin promotion via the new `set_devotee_admin()` RPC and admin
self-edits all still work.

Post-apply verification on live, again inside a `DO` block that always
raises (so every write rolled back — confirmed afterwards that the probe
row was gone): self-promotion blocked, profile edit still writes,
`apply_to_service()` still returns `confirmed`, a hand-written `confirmed`
row rejected by RLS, `set_devotee_admin()` refused for a non-admin and
accepted for an admin, directory read unaffected.

One thing to know if you write a `revoke ... from public` in a future
migration: **it will not do what you expect on this project.** Supabase's
default privileges grant `anon` and `authenticated` their rights
*directly*, not through `PUBLIC`, so revoking from `PUBLIC` leaves both
roles holding the privilege — the first version of this migration revoked
EXECUTE from `PUBLIC` and `anon` could still call every RPC afterwards.
Name the roles explicitly, and check `has_function_privilege('anon', ...)`
(or `has_column_privilege`) rather than assuming the revoke landed.

**Also fixed — directory PII** (`supabase/migrations/
2026-08-09-restrict-devotee-directory-pii.sql`) — **written and verified,
deliberately NOT applied to the live project yet. Apply it only after a
build containing these client changes is deployed.** The migration makes
`select("*")` on `devotees` a permission error, and the build currently in
production still does exactly that (this repo's previous code, and possibly
the darshan feature, which lives only on the project and is not in this
repo). Applying first would 42501 the profile and directory screens for
real users. Order: ship the app, then run the migration, then re-verify.
Until it is applied, contact details remain readable by any signed-in
devotee. `devotees_select` handed
every column of every row to any signed-in session; the directory screen
hid email/age/gender behind `isAdmin` **client-side only**, so the contact
details of every devotee were one `select=*` away. RLS has no column
dimension, so the fix is a column grant: `email`, `mobile`, `age` and
`appsheet_id` are no longer readable off the table by a normal session —
for any row, including its own. Reads were re-pointed at three narrower
things: the `devotee_directory` view (invoker-rights, safe columns only)
for anyone looking at someone else, `my_devotee_profile()` for your own row
in full, and `admin_devotee_directory()` (gated on `is_admin()`) for the
admin view. Verified on live in a rolled-back `DO` block: reading another
devotee's email is denied, the directory view and name lookups still work,
own-row email arrives via the RPC, and the admin RPC refuses a non-admin.

Because of this, **`select("*")` on `devotees` is now a hard 42501 for
clients** — `packages/api/src/queries/devotees.ts` no longer does it
anywhere, and neither should new code. `useProfile()` also moved to its own
cache key (`devoteesKeys.me`): it holds the full row while
`devoteesKeys.detail(id)` holds the directory shape, and sharing a key
would have let a lookup of *yourself* by id silently replace your profile
with a row that has no email.

**Open — not fixed, needs a decision:**

- **Avatars are public and path-guessable.** The `avatars` bucket is
  `public: true` and the object path is `{devotee_id}/avatar.jpg`, with the
  IDs available from the directory — so any avatar can be fetched without a
  session. `audio` and `darshan-images` are public read by design; this one
  is a judgement call.
- **Leaked-password protection is disabled** on the project (Supabase
  advisor). Dashboard → Authentication → Passwords.

**Live drift is worse than "some columns are missing".** Two whole features
exist only on one side:

- The **personal reminder** work is repo-only: live `notifications` has no
  `recipient_devotee_id` column, and none of `supabase/reminders.sql`'s
  functions exist on the project. Every live notification is a broadcast.
  That is why the `notifications_select` fix in the new migration is
  wrapped in a column-existence guard — it applies the recipient scoping
  only where the column exists.
- The **darshan** feature is live-only: `darshans`, `darshan_favorites`,
  `device_push_tokens`, `devotees.darshan_notifications_enabled` and the
  `darshan-images` bucket are all on the project and appear nowhere in
  `supabase/`. Treat `schema.sql` as the source of truth for a *fresh*
  project only, and diff against live before proposing any policy change.
