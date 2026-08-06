# Space Kharagpur — Scaffold + Comments/Notifications/Approval Implementation Plan

## Context

Space Kharagpur is a planned mobile+web app for IIT Kharagpur's ISKCON community, replacing WhatsApp-based coordination for seva sign-ups, class listings, yatra registration, and admin announcements. A prior design session ("grilling") worked out the full data model and UX rules for three specific features — service comments, a notifications system with public reply threads, and an admin seva-approval queue — plus the standing rule that admins have unrestricted access to every action in the app.

The working directory currently contains **no application code at all** (verified: only `.git`, `.claude/`, `.agents/`, `skills-lock.json` exist). Everything described as "already built" in the original brief doesn't exist on disk here, so this plan scaffolds the entire monorepo from nothing and builds the three new features directly on top of that scaffold, rather than layering onto existing code.

Environment facts confirmed: Node v22.15.0, corepack v0.32.0 (pnpm available via corepack, not installed globally), **no Docker**, **no Supabase CLI**. This means local schema validation against a real Postgres instance (`supabase db reset`) is **not possible in this environment** — schema correctness can only be checked by careful review + eventual manual testing against a real hosted Supabase project.

## Data model (final)

7 tables, all RLS-protected via a shared `is_admin()` helper so admin bypasses every restriction:

- **devotees**: id (=auth.uid()), name, email, mobile, appsheet_id, is_admin, created_at
- **services**: id, title, description, type (`open`|`closed` — closed = terminal, no longer accepting, no exceptions), capacity, created_at
- **service_volunteers**: id, service_id, devotee_id, status (`confirmed`|`pending`|`rejected`), created_at, **UNIQUE(service_id, devotee_id)** — one application ever, no resubmission. Apply logic: open+under capacity → confirmed; open+at capacity → pending; closed → blocked client-side. Admin can freely change any row to any status, always (capacity is a soft warning only, never a DB-enforced cap).
- **service_comments**: id, service_id, devotee_id, message, created_at. RLS: read/insert only if devotee has a `service_volunteers` row for that service (any status), or is admin. No update policy at all (append-only); delete restricted to admin only.
- **notifications**: id, type (`general`|`reminder`), message, service_id (nullable FK), yatra_id (nullable FK), sent_by, send_at (nullable — null=now, set=scheduled), created_at. **CHECK constraint**: service_id and yatra_id can't both be set. Admin-only write; all devotees read.
- **notification_comments**: id, notification_id, devotee_id, message, created_at. Open to **any authenticated devotee** (not enrollment-gated) — the public Q&A channel. No update; delete restricted to admin only.
- **classes**, **yatras**: as originally specified (admin-only writes for classes; yatras just holds name + `appsheet_deep_link` for deep-linking out).

## Standing principle

Admin (`devotees.is_admin = true`) has unrestricted access everywhere — RLS policies are written as `is_admin() OR <normal condition>` throughout, never a hard block for admin.

## Implementation order

1. **Workspace bootstrap** — `corepack enable`, pin pnpm via `corepack prepare pnpm@11.18.0 --activate`, root `package.json` + `pnpm-workspace.yaml` (packages: `apps/*`, `packages/*`), `turbo.json` (pipeline: build/dev/lint/typecheck, typecheck depends on `^typecheck`), root `tsconfig.base.json` (strict, path aliases for `@space-kharagpur/api`/`ui`), `.gitignore`.
2. **`supabase/schema.sql`** — tables → `is_admin()` helper (security definer, stable) → RLS enable + policies per table → indexes (`service_volunteers(service_id)`, `(devotee_id)`, `service_comments(service_id)`, `notification_comments(notification_id)`, `notifications(send_at)`). Written before types/queries since everything downstream derives from it.
3. **`packages/api`** — Supabase client (`EXPO_PUBLIC_SUPABASE_URL`/`_ANON_KEY` env vars), hand-written types mirroring schema.sql, then one **query-fn + TanStack-Query-hook pair per entity** (services, service_volunteers, service_comments, notifications, notification_comments, classes, yatras, devotees/auth) following one consistent pattern shown once for `services` (`fetchServices`/`useServices`, `fetchServiceById`/`useService`, mutation hooks invalidate the relevant query key on success). `service_volunteers` gets the apply-state-machine mutation: fetch service type+capacity, count confirmed rows, insert confirmed/pending accordingly, rely on the UNIQUE constraint + Postgres error code `23505` for "already applied" (known limitation: this count-then-insert isn't race-proof under concurrent applies right at the capacity boundary — accepted, since capacity is explicitly soft).
4. **`packages/ui/theme.ts`** — saffron/maroon/gold color scales, spacing/radii tokens, typography using Cormorant Garamond (via `@expo-google-fonts/cormorant-garamond`), plus a `useAppFonts` hook for the root layout's splash-gate. No DB dependency — can be built in parallel with steps 2-3.
5. **`apps/mobile` scaffold** — `pnpm dlx create-expo-app@latest apps/mobile --template default` (confirm Expo Router present; if not, `npx expo install expo-router ...` and set `"main": "expo-router/entry"`), add `react-native-web`/`react-dom`/`@expo/metro-runtime` for web, link workspace deps (`@space-kharagpur/api@workspace:*`, `@space-kharagpur/ui@workspace:*`), `metro.config.js` with `watchFolders` at repo root (pnpm+Metro monorepo resolution), `.env.example`.
6. **Screens** (Expo Router `app/` tree, last since everything depends on 1-5):
   ```
   app/_layout.tsx              # fonts + QueryClientProvider + auth-gate redirect
   app/login.tsx                 # Google OAuth via supabase.auth.signInWithOAuth
   app/(tabs)/_layout.tsx        # tabs; 5th "Approvals" tab rendered only when useProfile().isAdmin
   app/(tabs)/seva/index.tsx     # Seva list
   app/(tabs)/seva/[serviceId].tsx   # NEW: Service Detail — apply button (4-state: closed/apply-confirm/apply-pending/already-applied) + enrolled-only comment thread
   app/(tabs)/classes/index.tsx  # tag filter + YouTube thumbnails (img.youtube.com/vi/{id}/hqdefault.jpg), tap → Linking.openURL to YouTube
   app/(tabs)/notifications/index.tsx        # NEW: devotee inbox/feed
   app/(tabs)/notifications/[notificationId].tsx  # NEW: announcement + open-to-all reply thread
   app/(tabs)/notifications/compose.tsx      # NEW, admin-only: message + link picker (discriminated union: none/service/yatra, mirrors the DB CHECK) + send-now/schedule toggle (schedule just sets send_at, no execution logic built this pass)
   app/(tabs)/yatras/index.tsx   # list, tap → Linking.openURL(appsheet_deep_link)
   app/(tabs)/profile.tsx        # stub: session info + admin badge, no edit form
   app/(tabs)/approvals.tsx      # NEW, admin-only: global list of status=pending rows across all services, approve/reject, capacity shown as non-blocking warning text
   ```

## Explicitly out of scope this pass

FCM push wiring; real-time admin popup (on-load list only); actual scheduled-notification execution (pg_cron/Edge Function — data model + UI toggle only); profile edit form; devotee comment edit/delete UI (disallowed by design).

## Verification

**Can do in this environment:**
- `pnpm install` at root succeeds, workspace packages link correctly.
- `pnpm turbo run typecheck` across all packages/apps (add `tsc --noEmit` script to each).
- `pnpm --filter apps/mobile exec expo start --web` boots and renders the auth-gated login screen (Supabase calls will fail against placeholder env vars — must be caught so it degrades to "no session" rather than crashing).

**Cannot verify here, flag as manual follow-up** (document in `docs/follow-up.md`):
- `supabase/schema.sql` applying cleanly against real Postgres — **no Docker, no Supabase CLI installed in this environment**, so `supabase db reset` isn't runnable here. Needs manual verification once the user has Docker or a hosted project.
- Google OAuth end-to-end, RLS policy behavior under real `auth.uid()` sessions (is_admin bypass, enrollment-gated comments), scheduled-notification execution, concurrent-apply race behavior — all require a live Supabase project.

## Critical files

- `supabase/schema.sql`
- `packages/api/src/queries/serviceVolunteers.ts` (apply state machine)
- `packages/api/src/queries/services.ts` (reference pattern for all other entities)
- `packages/ui/src/theme.ts`
- `apps/mobile/app/_layout.tsx`, `app/(tabs)/_layout.tsx`
- `apps/mobile/app/(tabs)/seva/[serviceId].tsx`, `app/(tabs)/notifications/compose.tsx`, `app/(tabs)/approvals.tsx`
- `pnpm-workspace.yaml`, `turbo.json`
