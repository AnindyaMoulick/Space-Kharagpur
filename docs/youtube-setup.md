# YouTube setup for the Video section

Everything the Video section needs from Google, in the order it has to be
done. The key that matters — the one the sync uses — lives only in Supabase
function secrets and never goes in the app bundle.

There is one optional exception, added later and covered in § 7: a read-only
playlist browser inside the app that talks to YouTube from the device and so
needs a *second*, separately restricted key. The sync does not use it, and
leaving it unset only disables that one screen.

## 1. A YouTube Data API key

1. Google Cloud console → pick (or create) a project.
2. **APIs & Services → Library → YouTube Data API v3 → Enable**.
3. **APIs & Services → Credentials → Create credentials → API key**.
4. Restrict the key: **API restrictions → YouTube Data API v3**. Leave the
   application restriction as "None" — the caller is a Supabase edge
   function, which has no fixed IP or referrer.

The default quota is 10,000 units/day. A sync run costs roughly one unit
per 50 videos fetched per playlist walked, plus one per 50 playlists to list
them — on the order of 40 units for a 500-video channel with a dozen
playlists. Since a run only happens when an admin taps **Sync now**, the
quota is a non-issue by construction.

## 2. The channel ID

The sync needs the channel's `UC…` ID, **not** the `@spacekharagpur`
handle. On the channel page: **… → Share channel → Copy channel ID**, or
read it out of the URL of any `youtube.com/channel/UC…` link.

## 3. Function secrets

```
supabase secrets set \
  YOUTUBE_API_KEY=AIza... \
  YOUTUBE_CHANNEL_ID=UC... \
  YOUTUBE_AUDIO_PLAYLIST_ID=PL...      # optional, Audio tab only

supabase functions deploy sync-youtube
```

`YOUTUBE_AUDIO_PLAYLIST_ID` is the pre-existing Audio-tab mapping and is
unrelated to video sections — leave it as it is.

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected into the
function automatically; don't set them by hand.

This key is never put in `apps/mobile/.env`: anything prefixed
`EXPO_PUBLIC_` is compiled into the app bundle, which is exactly where a key
with a project's full API surface behind it must not be. See § 7 for the
separate, restricted key the in-app playlist browser uses.

## 4. Running the sync

There is no schedule. An admin taps **Classes → Videos → Sync now**, and
that is the only thing that pulls the channel — nothing runs on a timer and
nothing runs when a screen opens.

The trade is deliberate: no pg_cron, no pg_net, no Vault secrets, nothing to
set up or keep working. The cost is that the app is exactly as current as
the last tap, so a video uploaded on Tuesday is not in the app until someone
taps on Wednesday.

Each tap walks every playlist to exhaustion, so the first tap on a fresh
project is the full backfill — there is no separate backfill script.

The function keeps a 5-minute throttle, but the app always passes
`force: true`, so it only ever absorbs an accidental double tap.

## 5. What a run does

Beyond pulling the video list, each run also:

- lists the channel's public playlists and creates a section for any it has
  not seen before, so a playlist added on YouTube needs no setup in the app
  — see § 6;
- fetches `videos.list` metadata for every video — duration, description,
  thumbnail, view count, publish time — 50 ids per call, 1 quota unit each;
- flags anything 60 seconds or under as a Short, which keeps it out of the
  listings without hiding it;
- parses chapters out of the description, by YouTube's own rule (first
  timestamp at 0:00, at least three, at least 10 seconds apart, or none at
  all). An admin can override them per video on the edit screen;
- notifies opted-in devotees about up to 3 genuinely new classes. The first
  successful run on a project notifies nobody, however many videos it pulls
  in — see `docs/video-reader-plan.md` § 5.6;
- marks videos that have disappeared from the channel with `removed_at`,
  which is *not* the same as an admin deleting one. If an implausible number
  seem to have vanished at once, it refuses the change and says so rather
  than emptying the app on a transient API failure.

## 6. Playlists and sections

This is the part that decides *where* a synced video lands.

**Nothing has to be mapped by hand.** Each run lists every public playlist
on the channel and creates a section for any it has never seen, then fills
all of them. So the whole workflow is:

1. On YouTube, put the classes in playlists — one per section, e.g. a
   "Bhagavad Gita — Chapter 1" playlist.
2. In the app, as an admin, tap **Classes → Videos → Sync now**.

The new sections appear with the playlists' own names. A playlist whose
title mentions Gita or Bhagavatam lands under that category; everything else
lands under **Other**, and an admin can move it in **Classes → Videos → +
Section**. That guess runs once, when the section is created, and never
again.

Only public playlists are visible to an API key, so a private or unlisted
playlist simply will not appear. **Classes → Videos → Playlists** shows what
YouTube actually reports for the channel, which is the quickest way to check
that before blaming the sync.

Hand-mapping still works and is still the way to control a section's name
and category up front: create the section, paste the playlist link (or its
`PL…` id) into the **YouTube playlist** field, and the discovery pass leaves
it alone. If a section you already made has the same name as a playlist in
the same category, that section adopts the playlist instead of a duplicate
being created next to it.

Videos on the channel that aren't in any playlist still sync — they arrive
under **Unsorted**, where an admin can open one and use **Edit class** to
file it. A section is never guessed from a video's title.

Notes on how the sync behaves once a video exists:

- A video is matched by its YouTube video ID, so re-running the sync never
  duplicates it.
- A video moved between two mapped playlists is re-filed on the next run.
- A video an admin filed into a hand-made section (one with no playlist)
  stays where they put it.
- A title renamed on YouTube is mirrored, unless an admin has edited that
  class in the app — their wording wins from then on. Sections work the same
  way: a sync-created section follows its playlist's title until an admin
  renames it, and a section an admin made is never renamed.
- Nothing deletes a section. A playlist removed from the channel leaves its
  section and its videos in place.

## 7. The in-app playlist browser (optional)

**Classes → Videos → Playlists** reads `playlists.list` from the device and
shows every public playlist on the channel with its thumbnail, video count,
`PL…` id, and whether the sync has turned it into a section yet. It is
admin-only and read-only — it changes nothing, it just answers "is that
playlist actually public?" without leaving the app.

Because it calls YouTube from the phone, it needs a key in the bundle:

```
# apps/mobile/.env
EXPO_PUBLIC_YOUTUBE_API_KEY=AIza...
EXPO_PUBLIC_YOUTUBE_CHANNEL_ID=UC...
```

Rules for that key, and they are not optional:

- **Create a second key.** Never reuse the one in Supabase secrets — a key
  in a bundle is readable by anyone who downloads the app.
- **Restrict it** to *YouTube Data API v3* under **API restrictions**. An
  unrestricted key can be lifted out of the bundle and spent against every
  API the Google Cloud project has enabled, on your bill.
- The data it can reach is public channel data — the same thing a
  logged-out visitor to youtube.com sees — so the exposure is bounded by
  quota, not by privacy.
- Leave both variables unset and the screen says so and loads nothing.
  Everything else in the app is unaffected.
