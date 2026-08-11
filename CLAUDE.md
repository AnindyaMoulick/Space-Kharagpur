# Space Kharagpur

pnpm + turbo monorepo. `apps/mobile` is an Expo (SDK 57) app with web support;
`packages/api` wraps Supabase (client, types, react-query hooks) and
`packages/ui` holds the theme. The database schema, RLS policies and migrations
live in `supabase/`. Supabase project ref: `mfpapqhrgjiedmhtjjgy`.

Read `apps/mobile/AGENTS.md` before writing Expo code.

## Building and testing

`docs/TESTING.md` is the full recipe — read it before trying to run or test the
app. Short version, from the repo root:

```bash
pnpm install
# write apps/mobile/.env from the Supabase project (see docs/TESTING.md)
pnpm typecheck                                    # `pnpm lint` is not usable yet
pnpm --filter mobile exec expo export -p web --output-dir dist
E2E_PASSWORD='<password>' node scripts/e2e/login.mjs
```

`scripts/e2e/login.mjs` signs in for real in Chromium against the built web
app. Test accounts are listed in `docs/TESTING.md`; their passwords are not
stored in the repo, so set one via Supabase before running the test. Sign-in
needs outbound access to the Supabase project host; everything else works
offline.
