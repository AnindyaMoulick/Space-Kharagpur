# Building and testing the app

Everything here runs from the repo root and needs no interactive input, so an
agent session can go from a fresh clone to a signed-in browser without asking
any questions.

## 1. Install

```bash
pnpm install
```

## 2. Write `apps/mobile/.env`

`apps/mobile/.env` is gitignored, so it does not survive a fresh clone or a
fresh container. Recreate it from the Supabase project rather than from a copy
kept in the repo — the Supabase MCP server can hand back both values for
project ref `mfpapqhrgjiedmhtjjgy`:

- `get_project_url` → `EXPO_PUBLIC_SUPABASE_URL`
- `get_publishable_keys` → `EXPO_PUBLIC_SUPABASE_ANON_KEY` (the `anon` key)

```
EXPO_PUBLIC_SUPABASE_URL=<project url>
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon key>
```

Without a Supabase MCP connection, copy the values from the Supabase
dashboard (Project Settings → API).

## 3. Build

```bash
pnpm typecheck
pnpm --filter mobile exec expo export -p web --output-dir dist
```

The web export lands in `apps/mobile/dist` (gitignored) and is a fully static
site — `app.json` sets `web.output: "static"`.

`pnpm lint` does not work yet: the repo has no ESLint config, so `expo lint`
tries to bootstrap one by downloading packages and fails outright in a sandbox
without general network access ("No ESLint config found. Configuring
automatically." followed by a proxy error). Treat `pnpm typecheck` as the
static check until an ESLint config is committed.

## 4. End-to-end login test

```bash
E2E_PASSWORD='<password>' node scripts/e2e/login.mjs           # non-admin devotee
E2E_ADMIN_PASSWORD='<password>' node scripts/e2e/login.mjs --admin
```

The script serves `apps/mobile/dist` on a random localhost port
(`scripts/e2e/serve.mjs`), drives it with Playwright's Chromium, fills the
email/password form on the login screen, and waits for the drawer home screen
("What would you like to do?") to confirm the session took. Screenshots of the
login screen and the signed-in home screen are written to
`apps/mobile/.e2e-artifacts/`. On failure it prints the failed network requests
and console errors, which is usually enough to tell an auth problem apart from
a bundling problem.

Playwright's browser is the container-provided Chromium at
`/opt/pw-browsers/chromium`; override with `PLAYWRIGHT_CHROMIUM_PATH` if yours
lives elsewhere. `E2E_HEADED=1` runs it non-headless.

## Test accounts

Two throwaway accounts exist on the live Supabase project, created directly in
`auth.users` with matching `auth.identities` and `public.devotees` rows and
pre-confirmed, so no email round trip is needed:

| Role | Email | Devotee row |
| --- | --- | --- |
| Admin | `claude-admin@example.com` | `is_admin = true`, gender `male` |
| Devotee | `claude-devotee@example.com` | `is_admin = false`, gender `female` |

Their passwords are **not** kept in the repo. Set one at the start of a session
(Supabase MCP `execute_sql`, or any psql connection) and pass the same value to
the test script via `E2E_PASSWORD` / `E2E_ADMIN_PASSWORD`:

```sql
update auth.users
   set encrypted_password = extensions.crypt('<password you choose>', extensions.gen_salt('bf')),
       updated_at = now()
 where email in ('claude-admin@example.com', 'claude-devotee@example.com');
```

Recreating the accounts from scratch, if they are ever deleted, means inserting
into `auth.users` (with `email_confirmed_at` set), `auth.identities` (provider
`email`, `provider_id` = the user id), and `public.devotees` (`id` = the user
id, `is_admin` as needed).

## Network requirement

The browser — and anything else in the sandbox — must be able to reach the
Supabase project host `mfpapqhrgjiedmhtjjgy.supabase.co`. In a restricted
egress environment that host has to be on the allowlist, otherwise sign-in
fails with `net::ERR_TUNNEL_CONNECTION_FAILED` on
`POST /auth/v1/token?grant_type=password` and the app stays on the login
screen. Everything else — install, typecheck, export, page render — works
offline.
