# Implementation plan — the Video section, rebuilt against the reader spec

**Written:** 2026-08-12
**Source documents:** `Space Docs/README.md`, `Space Docs/DESIGN-SPEC.md`, `Space Docs/TECHNICAL-SPEC.md`, `Space Docs/player-prototype.jsx`
**Starting point:** the Video section rebuild recorded in `docs/follow-up.md` § "Video section rebuild (2026-08-12)" — implemented and typechecking, migration believed applied, edge function deployed, a successful sync run not yet confirmed.

---

## 1. What this plan is

The Space Docs specify a standalone product: a public, unauthenticated, mobile-first PWA (Vite + React on Vercel) mirroring one YouTube channel, with its own `videos` table, its own visual system, VAPID web push, and a service worker. Its prototype's mock data is open-movie and colour-grading content; its design vernacular is broadcast/edit-suite; it lists the channel ID as a hard blocker still to be supplied.

This repository is a different thing: a private Expo/React Native app for Space Kharagpur, with Supabase auth, devotee/admin roles, RLS on every table, and nine feature areas of which Video is one. It already implements the ingest half of the technical spec in its own shape — `class_sections` + `classes` rather than `videos`, playlist→section mapping, a `sync-youtube` edge function.

**The docs are therefore treated as a feature backlog for the existing Video section**, not as a second product to build. Everything that exists in them only because they assumed a browser PWA is discarded (§ 10). Everything that describes real capability the app lacks is adopted, in the app's own idiom.

---

## 2. Decision log

Settled in the design interview of 2026-08-12. Where a decision has a non-obvious consequence, it is stated.

| # | Decision | Choice | Consequence |
|---|---|---|---|
| 1 | Product framing | Backlog for the existing Expo Video section | PWA, Vercel, service worker, VAPID all dropped |
| 2 | Sync trigger | **Admin tap only** | No cron, no pg_cron/pg_net/Vault setup, no on-mount sync. The channel is only as current as the last tap |
| 3 | Quota | Non-issue by construction | No `units_today` counter needed; a few taps a week against 10,000 units/day |
| 4 | Walk depth | Paginate until exhausted | Full channel history, always. `MAX_PAGES` is deleted, not raised |
| 5 | Metadata | `videos.list` added to the sync | Unlocks duration, description, views, thumbnails, Shorts detection, chapters, search |
| 6 | Shorts | Flagged and filtered from listings | Filter on `is_short`; never write `hidden`, which means "an admin deleted this" |
| 7 | Push | Inside `sync-youtube`, capped, backfill-guarded | Follows the `send-darshan-push` Expo pattern, not VAPID |
| 8 | Information architecture | Sections stay: categories → sections → videos | The rebuild is preserved; the spec's flat feed is rejected |
| 9 | Visual system | ~~Whole Video section goes dark~~ **Reversed 2026-08-12** — see below | Type only: Barlow + Barlow Condensed + IBM Plex Mono on the app's existing peach canvas |
| 10 | Search | Global, on the Video tab | `tsvector` + GIN over title and description |
| 11 | Player | Full custom surface per the design spec | Gated on a throwaway bridge prototype first. The largest item in this plan by far |
| 12 | Chapters | Parsed, plus an in-app admin editor | Manual wins over parsed. Guarantees the scrubber has something to show |
| 13 | Order | Commit the rebuild, then the sync rework, then the rest | First two commits ship in a day; the player does not |

---

## 3. What is already true

Not to be rebuilt. The repo already satisfies these parts of the technical spec:

- The browser never calls the YouTube API. The key lives only in edge function secrets; the app embeds the player, which needs no key.
- `search.list` is never called. `channels.list` → `contentDetails.relatedPlaylists.uploads` → `playlistItems.list` is already the path, at 1 unit.
- One shared database cache serves every user; nothing is fetched per-devotee.
- Ingest state and failure visibility exist: `youtube_sync_state` with `last_status`, `last_error`, `last_run_at`, `uploads_playlist_id`.
- Tombstone rows (`Private video`, `Deleted video`) are already dropped during ingest.
- Duplicate prevention already works by YouTube video ID, hidden rows included.
- The "no human has edited this row" test already exists: `updated_at == created_at`.
- Offline metadata caching already ships, via the TanStack Query AsyncStorage persister.
- Expo push already works end to end — token registration, a per-devotee opt-in column, chunked sends at 100, dead-token handling — in `send-darshan-push`.

---

## 4. Schema changes

One migration, `supabase/migrations/2026-08-13-video-metadata.sql` (rename to the day it is written). `supabase/schema.sql` is updated to match in the same commit.

```sql
alter table classes
  add column description  text not null default '',
  add column duration_s   int,
  add column thumb_url    text,
  add column view_count   bigint not null default 0,
  add column published_at timestamptz,
  add column is_short     boolean not null default false,
  add column notified     boolean not null default false,
  add column chapters_auto   jsonb not null default '[]',
  add column chapters_manual jsonb;

-- Every row that exists before push is built must never notify. This is the
-- single most damaging line to omit in this whole plan, and its absence is
-- silent until the first sync after push ships fans out a notification for
-- every video in the channel's history.
update classes set notified = true;

-- The sync moves from per-row updates to one upsert; this is what makes
-- onConflict work. Partial, because manual rows may legitimately duplicate
-- a synced youtube_id (see the sync function's comment on that choice).
create unique index classes_youtube_id_synced_idx
  on classes (youtube_id) where source = 'youtube';

alter table classes add column search_tsv tsvector
  generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'B')
  ) stored;

create index classes_search_idx on classes using gin (search_tsv);

alter table devotees add column class_notifications_enabled boolean not null default true;
```

Nullable `duration_s`, `thumb_url`, and `published_at` rather than defaulted: a null means "this row predates the metadata sync", which is distinguishable from a genuine zero. The next sync fills them.

`chapters_manual` is nullable on purpose — the client resolves `coalesce(chapters_manual, chapters_auto)`, so null means "nobody has overridden this", which an empty array could not express.

The live schema on this project has drifted from the migration folder repeatedly (see the history in `docs/follow-up.md`). Probe `information_schema` before assuming any earlier migration ran, and verify each object exists after running this one — long scripts have silently truncated at a `$$` block in the Dashboard SQL editor before.

---

## 5. Sync rework

Two commits' worth of change to `supabase/functions/sync-youtube/index.ts`, and the removal of a hook.

### 5.1 Trigger model

The function currently runs from two places: pg_cron every 30 minutes, and `useYoutubeSyncOnMount` on every Classes screen open. Both go.

- Delete `useYoutubeSyncOnMount` from `packages/api/src/queries/youtubeSync.ts` and its call site at `apps/mobile/src/app/(drawer)/classes/index.tsx`.
- Keep `useSyncYoutube`. It becomes admin-only and always passes `force: true`.
- Add a **Sync now** control to the Video tab's existing admin row in `apps/mobile/src/components/classes/VideoTab.tsx`, beside "+ New section" and "+ Add video". It reports what came back — added, updated, or nothing new — rather than the current silent-on-empty behaviour, because a deliberate tap deserves an answer.
- Delete `supabase/youtube-sync.sql`. Leaving unused cron SQL in the tree invites someone to run it later and quietly reintroduce the trigger model this plan removed.
- `MIN_INTERVAL_MS` stays as a guard against a double tap, but with `force: true` always set it will not fire in normal use.

Four places describe the old two-trigger design in prose and become wrong: the header comment of `sync-youtube/index.ts` (the "Invoked two ways" block), the screen comment in `classes/index.tsx`, `docs/youtube-setup.md` § 4, and `docs/follow-up.md`. All four are corrected in the same commit as the code.

The cost of this model, stated plainly: if no admin taps for a week, the app shows a week-old channel, and no notification goes out for anything uploaded in between. That is accepted in exchange for deleting the entire pg_cron/pg_net/Vault surface — which had not been set up anyway, and which this environment has no CLI to manage.

### 5.2 Walk depth

Delete `MAX_PAGES` and the loop bound. Follow `nextPageToken` until it is absent, for the uploads playlist and every mapped section playlist.

Cost at a realistic size: a 500-video channel with six mapped playlists is roughly ten pages for uploads plus whatever the sections hold — on the order of 20–30 units per tap. Against 10,000 units a day this does not need a counter, a cap, or an early exit. The 4-page cap silently truncated the channel at its 200 most recent videos; nobody would have noticed until an older class was missing.

### 5.3 Metadata

After the `desired` map is built and before reconciliation, batch its video IDs 50 at a time into `videos.list?part=snippet,contentDetails,statistics` and merge the result into each `DesiredClass`: `description`, `duration_s` (ISO-8601 duration parsed to seconds), `thumb_url` (prefer `maxres`, fall back to `high`), `view_count`, `published_at`, `is_short` (`duration_s <= 60`), and `chapters_auto` (§ 5.5).

The `≤180s` `HEAD youtube.com/shorts/{id}` check the technical spec describes for the grey zone is **not** implemented. It is a refinement over the duration rule, not a correctness requirement, and it costs a request per video.

**The trap that must not be lost here.** `view_count` changes on every run, so the sync now writes to nearly every row every time. `updated_at` must not be stamped by those writes: `updated_at == created_at` is the test that decides whether a title renamed on YouTube may be mirrored, and stamping it unconditionally would mark every synced row as human-edited and freeze titles forever. There is no database trigger stamping `updated_at` on `classes` (confirmed in `supabase/schema.sql`; both app mutations set it explicitly), so this holds as long as the sync's write path keeps omitting the column. It needs a comment at the write site saying so.

### 5.4 Upsert

With metadata refreshing every row, the current per-row `update()` loop becomes one round trip per video. Replace it with a single `upsert` on `onConflict: "youtube_id"`, using the partial unique index from § 4.

The existing reconciliation rules survive unchanged and must be preserved explicitly in the upsert payload, because an upsert is easier to get wrong than an update:

- A section is only re-filed when the row is unfiled or was filed by an earlier sync run. A video an admin moved into a hand-made section stays there.
- A title is only mirrored when `updated_at == created_at`.
- First mapped playlist wins when a video appears in two.
- Hidden rows are still matched, so an admin's delete of a synced class sticks.

### 5.5 Chapter parsing

Transcribe the parser from the technical spec exactly. It matches YouTube's own rule, and any deviation means the app's chapters disagree with the source: the first timestamp must be `0:00`, there must be at least three, and each must be at least 10 seconds after the one before. Any violation returns no chapters at all rather than a partial list.

Parsed chapters go to `chapters_auto` on every sync. `chapters_manual` is never touched by the sync.

### 5.6 Push

After inserting fresh rows, and only then:

- Select rows where `notified = false and is_short = false and hidden = false`, newest first, limited to 3. The cap is what stops a bulk playlist import from spamming every device.
- **Skip the push block entirely when the run is a backfill** — when `youtube_sync_state.last_success_at` is null, or when the fresh count exceeds the cap. Mark those rows `notified = true` without sending. Combined with the `update classes set notified = true` in § 4, this is a belt-and-braces guard on the storm.
- Send via Expo's push API, following `supabase/functions/send-darshan-push/index.ts`: `https://exp.host/--/api/v2/push/send`, chunked at 100, gated on `devotees.class_notifications_enabled`, pruning dead tokens on the error tickets Expo returns.
- Deep link to the class detail route via the app's existing `space-kharagpur` scheme.
- Mark each notified row `notified = true` after its send.

Push ships **after** the first exhaustive backfill run has already happened. Ordering is the mitigation; the guards are the backstop.

### 5.7 Reconciliation

Diff the ID set each run and mark rows whose video has vanished from the channel. This needs a third state — `removed_at timestamptz` — and must not reuse `hidden`, which already means "an admin deleted this". A video that YouTube lost and a video an admin chose to hide are different facts and the app should be able to tell them apart.

Deferred to last; it is polish, and it is the only item here that can misfire destructively if the diff is wrong (a transient API error returning an empty playlist must never be read as "the channel deleted everything").

---

## 6. The visual system

> **Reversed, 2026-08-12, at the user's instruction.** The section was built dark and then put back on the app's own peach canvas. The reasoning below stands as the record of what was decided and why; what shipped keeps the *typography* and drops the *palette*. One app, one canvas — a black island inside it read as a different app rather than as a deliberate choice.
>
> What actually shipped:
>
> - `videoColors` in `packages/ui/src/theme.ts` still exists and every screen still points at it, but its values are now the app's own (`colors.background`, `colors.surface`, `colors.textPrimary`, `colors.accent`, …). Retuning the group was a one-file change precisely because nothing hard-codes a colour.
> - `playerColors` is new, and is the one place light-on-dark survives: the player's controls and the duration chip on a thumbnail are drawn *over video frames*, which are not page backgrounds. Amber rather than the app's coral there, because coral is unreliable over arbitrary footage.
> - `videoTypography` is unchanged and is the part that was worth keeping — Barlow Condensed headers, and every number in IBM Plex Mono.
> - The Classes segmented control no longer straddles two systems; both tabs are the same canvas.

The original decision, kept for the record: the Video section adopts the design spec's system whole — the tab, the section screens, the cards, and the player — while Audio keeps the app's saffron light theme, so the segmented control at the top of Classes straddles two visual systems. That is a deliberate choice and has to look deliberate — the dark side needs to be fully committed, because a half-dark screen reads as a bug.

### Tokens

Added to `packages/ui/src/theme.ts` as a separate named group rather than by changing the existing palette, which eight other feature areas depend on. **The values below are the dark draft's; see the note above for what they are now.**

| Token | Value | Role |
|---|---|---|
| `bg` | `#000000` | Page. True black — OLED power, and thumbnails become the only chromatic thing on screen |
| `surface` | `#0C0C0E` | Sheets, overlays |
| `surface2` | `#101013` | Thumbnail placeholder base |
| `ink` | `#F2F2F0` | Primary text — warm off-white, not pure white |
| `inkMute` | `rgba(242,242,240,0.35)` | Metadata, timestamps |
| `inkFaint` | `rgba(242,242,240,0.15)` | Dividers |
| `accent` | `#FF9E1B` | Amber. Progress, active chapter, current timecode, engaged control |
| `tally` | `#FF3B30` | Unwatched marker only. Never anything else |
| `hairline` | `rgba(255,255,255,0.06)` | Borders |

The rule that governs them: amber marks *state that is currently true*; tally-red marks *something you have not seen*. The roles never mix. (On the light palette the two reds collapse into the app's single red — a 6px dot before a title is never mistaken for a Delete button.)

### Type

Three families installed alongside the existing Inter and Lora: `@expo-google-fonts/barlow-condensed` (700, uppercase, tight tracking — headers only), `@expo-google-fonts/barlow` (400/500/600 — titles, body, UI copy), `@expo-google-fonts/ibm-plex-mono` (400/500 — every number).

The mono/sans split is load-bearing rather than decorative: it is what makes the section read as an instrument rather than a content app. **Any number rendered in a non-mono face is a bug** — timecode, duration, view count, dates, speed, labels. This is the rule that made a player-only dark zone incoherent and forced the whole-section decision.

Scale: 30 display / 15 title / 13 body / 11 meta / 10 label / 9 eyebrow. Label and eyebrow uppercase with 0.2–0.3em tracking.

### Card

At the section screen, where videos actually list:

- 16:9 thumbnail, 6px radius, from `thumb_url` with the constructed `youtubeThumbnailUrl(id)` as fallback.
- Duration chip bottom-right, mono 10px on `black/85`, from `duration_s`.
- Resume bar across the bottom of the thumbnail, rendered **only above 5 seconds watched** — below that it is a stray sliver from an accidental tap.
- Tally dot, 6px, before the title, only when genuinely unwatched.
- Meta line `184K views / today` in mono, faint slash separator, from `view_count` and `published_at`.

### Motion

0.22s for chrome fade; 0.28s `cubic-bezier(.2,.8,.2,1)` for player dismiss. Buttons scale to 0.9 on press. Reduced motion kills all of it — the web spec's `prefers-reduced-motion` becomes `useReducedMotion()` from `react-native-reanimated` (already a dependency at 4.5.1). Non-negotiable, per the spec.

### Accessibility floor

Every icon button carries an accessibility label and is at least 44×44. The scrubber is a slider with min/max/now values. Amber on black is 9.8:1 and muted ink on black is 4.9:1; both pass.

---

## 7. The player

The largest item in this plan, and the one where the source documents transfer worst.

### 7.1 Why it is harder here than in the docs

The design spec assumes a browser: a real `<iframe>`, the IFrame Player API loaded into the same document, synchronous method calls. On native there is no document — the player lives inside `react-native-webview` (13.16.1, already a dependency), so:

- Every control becomes `injectJavaScript`; every reading returns over `onMessage`. `getCurrentTime()` cannot be read synchronously.
- The scrubber must be driven by a polling loop (250ms is the usual choice) with local interpolation between ticks, or it visibly stutters.
- Scrub-drag latency is a bridge round trip, not a function call.
- The spec's CSS fake-fullscreen rationale — "iOS Safari can only fullscreen a real `<video>`, never a `<div>`" — is void on native. Fullscreen becomes orientation lock plus hidden status bar, a different problem with different code.
- `player-prototype.jsx` is React DOM with Tailwind and lucide icons. It is a reference for interaction design and layout only. Every gesture rebuilds on `react-native-gesture-handler` (2.32.0, already a dependency).

Expo SDK 57 is the target and its APIs have moved; per `apps/mobile/AGENTS.md`, read the versioned docs at `https://docs.expo.dev/versions/v57.0.0/` before writing any of this rather than working from memory.

### 7.2 The gate

**Build a throwaway bridge prototype first**, against one hardcoded video, before any of the control surface exists. It needs to answer one question: does 250ms position polling over the WebView bridge hold up on a real mid-range Android without stutter?

If it does not, that is the moment to reconsider the scope of this phase — not after the scrubber has been built. The design spec is right that a custom control surface either reads as deliberate or reads as broken, and a stuttering scrubber is the second thing.

### 7.3 What gets built

Player parameters: `controls=0 · playsinline=1 · disablekb=1 · rel=0 · iv_load_policy=3 · fs=0`, on `youtube-nocookie.com` as the current component already uses.

| Control | Call |
|---|---|
| Play / pause | `playVideo()` / `pauseVideo()` |
| ±10s | `seekTo(getCurrentTime() ± 10, true)` |
| Scrub | `seekTo(t, true)`, gesture-driven |
| Speed | `setPlaybackRate(r)`, 0.5→2× |
| Mute | `mute()` / `unMute()` |
| Chapters | `seekTo(chapter.t, true)` |
| Buffered | `getVideoLoadedFraction()` |
| Captions | `loadModule('captions')` — undocumented, feature-detect and hide the button rather than ship a dead control |

The signature element is the chapter-segmented scrubber: the seek bar physically divided into chapter segments with 2px gaps, each filling independently, so the structure of the video is visible without a tap. This is the one place boldness is spent.

Gestures: single tap toggles chrome (280ms delay to disambiguate from a double-tap); double-tap left/right seeks ∓10s with a radial ripple; swipe down follows the finger with fading opacity and dismisses past 110px; scrubber drag thickens the bar 3→6px and grows the thumb 10→14px. Chrome shows on open, hides after 2.8s idle, wakes on any interaction — fade only, never a slide.

Deliberately absent, and the spec's reasons hold on native too: no volume slider (`setVolume` is ignored on iOS), no quality selector (`setPlaybackQuality` has been a no-op since 2019), no picture-in-picture (impossible on an iframe), no native fullscreen.

A residual YouTube watermark and a "Watch on YouTube" affordance in some paused states cannot be removed without violating YouTube's terms. Extracting raw stream URLs to avoid this is both a terms violation and operationally fragile; it is permanently out of scope.

### 7.4 Resume and unwatched

Per-video position in AsyncStorage — the spec's `localStorage`, in the Expo idiom. No table, no RLS, no auth coupling, matching the spec's reasoning. Written from the same polling loop that drives the scrubber. Drives both the resume bar and the tally dot on the card.

### 7.5 Chapter editor

`chapters_manual` is authored in the app, not in Supabase Studio. The docs chose Studio only because that product had no admin UI; this one does — `apps/mobile/src/app/(drawer)/classes/video/create.tsx` already doubles as the edit screen. Add a repeatable row of timecode + label, seeded from `chapters_auto` so marking up a video starts from whatever was parsed rather than from nothing.

This is what guarantees the scrubber has something to show. Lecture descriptions frequently carry no timestamps, and the parser is strict by design — without an editor, the boldest element in the design would never render on most videos.

---

## 8. Search

A single field at the top of the Video tab. Searches title and description across every section and Unsorted, excluding Shorts and hidden rows, newest-first within rank.

```sql
create or replace function search_classes(q text)
returns setof classes language sql stable as $$
  select * from classes
  where hidden = false
    and is_short = false
    and (q = '' or search_tsv @@ websearch_to_tsquery('english', q))
  order by ts_rank(search_tsv, websearch_to_tsquery('english', coalesce(nullif(q, ''), 'a'))) desc,
           created_at desc
  limit 50;
$$;
```

A function rather than a client-side `.textSearch()` call, so the ranking expression lives in one place.

Results render as a flat video list — the one place the design spec's flat-feed shape genuinely fits. Empty state per the spec's copy: `Nothing matches "query".` with an amber "Show all videos" action. No apology, and it offers the way out.

This is a third query path on a screen that currently costs two small queries, but it only runs when someone types.

---

## 9. Work order

Each numbered item is one commit. Nothing starts until item 1 is done, because the working tree currently carries a large amount of unrelated uncommitted work (daily-seva, darshan Drive storage, home screen) that must not be swept in.

| # | Work | Done when |
|---|---|---|
| 1 | Verify the existing sync in the Dashboard SQL Editor; commit the Video rebuild alone | `youtube_sync_state.last_status = 'ok'` with synced rows present, and the rebuild is committed without unrelated changes |
| 2 | Sync rework: paginate to exhaustion, delete `useYoutubeSyncOnMount`, admin "Sync now" button, delete `youtube-sync.sql`, correct four prose sites | An admin tap pulls the full channel history; nothing else can trigger a sync |
| 3 | Metadata migration + `videos.list` + Shorts flag + chapter parsing + upsert | Every synced row has a duration; Shorts no longer appear in sections |
| 4 | Dark visual system across the Video tab and section screens, new cards | The Video section is fully committed to the dark system and reads as deliberate |
| 5 | Global search | Typing finds a class across sections; empty state matches the spec's copy |
| 6 | Chapter editor in the admin edit screen | An admin can author chapters on a video whose description has none |
| 7 | **Player bridge prototype** — throwaway, one hardcoded video | Position polling holds at 250ms on a real mid-range Android, or the phase is rescoped |
| 8 | Full custom player: chrome, transport, gestures, chapter-segmented scrubber, resume | The scrubber shows chapter structure and resume survives a reopen |
| 9 | Push inside `sync-youtube`, capped and backfill-guarded | A newly uploaded video notifies opted-in devotees on the next admin tap — and the backfill notified nobody |
| 10 | Removed-video reconciliation, sync staleness surfaced in the UI | A video pulled from the channel stops showing, distinguishably from an admin delete |

Items 1–3 are shippable within a day or two each. Items 7–8 are the bulk of the work in this plan; sequencing them late is deliberate, so that everything cheap is already delivered before the expensive risk is taken.

---

## 10. Rejected from the source documents

| In the docs | Verdict |
|---|---|
| Vite + React + Vercel static hosting | Rejected — the app is Expo; there is no second frontend |
| Service worker, Workbox, PWA manifest, Home Screen install prompt | Rejected — native app. TanStack Query's AsyncStorage persister already covers offline metadata |
| VAPID web push, `push_subscriptions` table, iOS 16.4 install constraint | Rejected — Expo push already works in this repo, per `send-darshan-push` |
| A separate `videos` table, `ingest_state`, `search_videos()` | Rejected — `classes`, `class_sections`, and `youtube_sync_state` are the equivalents; a second table would fork the data model |
| Public anon read policies, no accounts | Rejected — conflicts with the app's RLS and admin model |
| Flat reverse-chronological feed as the main screen | Rejected — sections are the point of the rebuild. The flat shape survives only in search results |
| `chapters_manual` edited in Supabase Studio | Rejected — the app has an admin edit screen; the docs chose Studio for lack of one |
| 5-minute poll cadence, pg_cron, `units_today` counter, hard stop at 8,000 | Rejected — admin-tap-only ingest makes all of it unnecessary |
| Backfill as a separate local Node script | Rejected — paginating to exhaustion makes the first ordinary sync the backfill |
| `HEAD youtube.com/shorts/{id}` grey-zone check | Deferred — a refinement over the duration rule, at a request per video |
| Native fullscreen, PiP, quality selector, volume slider | Agreed and already absent — the reasons hold on native too |
| Extracting raw stream URLs | Permanently out of scope — terms violation, as the docs state |

---

## 11. Traps

Carried forward from the last session, plus the ones this plan introduces.

- **The live database drifts from the migration folder.** `classes.hidden` and `classes.source` were once missing even though `class_sections` existed. Probe `information_schema` before assuming any migration ran.
- **Long SQL truncates in the Dashboard editor.** A previous paste silently stopped at a `$$` block, so `class_section_overview()` was never created while everything before it was. Verify each object exists afterwards rather than trusting a green result.
- **`updated_at` on `classes` is load-bearing.** Equality with `created_at` is the "no human has edited this row" test. Metadata refresh must not stamp it (§ 5.3).
- **`notified` must be backdated in the same migration that adds it.** Otherwise the first sync after push ships notifies for the entire channel history. Silent until it fires.
- **`useSectionClasses(null)` is a real query** — the Unsorted bucket — so "not known yet" cannot be expressed by the id alone. Hence the `enabled` option on that hook.
- **`hidden` must not be overloaded.** It means "an admin deleted this". Shorts filtering uses `is_short`; removed videos use `removed_at`.
- **A transient API failure must never be read as "the channel deleted everything"** by the reconciliation diff in § 5.7.

---

## 12. Open items

1. **Has the sync ever succeeded?** Unconfirmed. Needs the verification query from the last handoff run in the Dashboard SQL Editor. The Supabase MCP connection available in this environment reaches a different project (`elwmlzqxekdmkvctfcbd`, "Preach"), not this app's (`mfpapqhrgjiedmhtjjgy`), so it cannot be checked from here.
2. **Is `2026-08-12-video-sections.sql` actually applied?** The session handoff says yes; `docs/follow-up.md` still says no. One of the two is stale and the answer gates item 1 of the work order.
3. **Channel video count.** Sizes the first exhaustive backfill and therefore how loudly the push guards need to work.
4. **The web build.** `app.json` sets `web.output: "static"` and `YoutubePlayer.web.tsx` exists as a plain `<iframe>` variant. The custom player needs either a web variant or an explicit decision that web keeps the bare embed. Recommendation: web keeps the bare embed initially — the bridge complexity exists only because of the WebView, and on web the IFrame API can be called directly, which is a different implementation rather than a shared one.
