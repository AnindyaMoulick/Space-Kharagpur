# Deploying the web app to Vercel

The Expo app exports a **static** web build (`app.json` sets
`web.output: "static"`), so Vercel serves plain files — there is no server
runtime, no serverless function, and nothing to configure beyond the build.

`vercel.json` at the repo root holds all of it. Keep Vercel's **Root
Directory** setting at the repository root; the paths in that file are
root-relative.

| Setting | Value | Where it comes from |
|---|---|---|
| Framework preset | Other | `"framework": null` |
| Install command | `pnpm install --frozen-lockfile` | `vercel.json` |
| Build command | `pnpm turbo run build --filter=mobile` | `vercel.json` |
| Output directory | `apps/mobile/dist` | `vercel.json` |

The build command runs `expo export -p web --output-dir dist` inside
`apps/mobile` (the package's `build` script). **That script is what Vercel
needs and what the repo went without for a long time** — with no `build`
task in any package, `turbo run build` did nothing at all, produced no
output directory, and the deploy failed on a missing output rather than on
anything wrong with the code.

## Environment variables — set these before the first deploy

In Vercel → Project → Settings → Environment Variables, for every
environment you deploy (Production and Preview):

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`

Both come from the Supabase project (Settings → API). The anon key is
public by design — it is compiled into the client bundle and is safe there;
RLS is what protects the data. Never put the `service_role` key in Vercel.

These are **build-time** values, not runtime ones: `babel-preset-expo`
inlines `process.env.EXPO_PUBLIC_*` into the bundle during the export. Two
consequences worth knowing:

- Changing either variable in Vercel does nothing until you **redeploy**.
- If they are missing at build time, the build still succeeds.
  `packages/api/src/client.ts` falls back to a placeholder URL so the app
  boots instead of crashing at import — the failure shows up later as every
  Supabase request erroring, which is much easier to misread. If the
  deployed site loads but nothing can sign in, check these first.

## Routing

Static export writes one HTML file per route, so `vercel.json` does two
things:

- `cleanUrls: true` — serves `/login` from `login.html`.
- `rewrites` — maps each dynamic route to its bracketed file, e.g.
  `/seva/:serviceId` to `/seva/[serviceId].html`, with a catch-all to
  `+not-found.html` last. Vercel checks the filesystem before applying
  rewrites, so real files (`/notifications/compose`, assets under `/_expo`)
  still win over the catch-all.

**Adding a dynamic route means adding a rewrite.** A new
`app/foo/[barId].tsx` will work while clicking through the app (the router
handles it client-side) and 404 on a direct link or a refresh until its
rewrite exists.

## If the build fails

- **"No Output Directory named 'public' found"** — the project is ignoring
  `vercel.json`, usually because the Root Directory is set to a
  subdirectory. Put it back to the repository root.
- **pnpm version.** The repo pins `packageManager: pnpm@11.18.0`. If Vercel's
  build image rejects that version, enable Corepack for the project
  (`ENABLE_EXPERIMENTAL_COREPACK=1` as an environment variable) so it honours
  the pin.
- **Node version.** The root `package.json` requires Node >= 22; set the
  project's Node version to 22.x if the default is older.
