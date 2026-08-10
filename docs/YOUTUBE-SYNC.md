# YouTube class sync

Classes are published to the ISKCON Kharagpur YouTube channel and appear in
the app on their own. Nobody pastes video IDs, and the app never calls
YouTube to build the list.

## How it works

A scheduled Supabase edge function reads the channel's uploads playlist and
inserts a row per new video into `classes`. The app reads `classes` and
nothing else.

```
YouTube channel
      |  (every 15 min, pg_cron -> pg_net)
      v
supabase/functions/sync-youtube-classes
      |  (insert, ignore duplicates on youtube_id)
      v
  classes table  <---- the app reads only this
```

Three things follow from that shape, and they are the three things that
were asked for:

- **The video never leaves YouTube.** A `classes` row holds the video ID,
  title, tag and publish date. No media is uploaded to Supabase storage.
- **Only new uploads appear.** `youtube_sync_state.sync_since` defaults to
  the moment the migration runs. The sync walks the uploads playlist
  newest-first and stops at the first video older than that, so the back
  catalogue is never imported and each run stays cheap.
- **The app does not re-fetch on every visit.** The list comes from the
  database with a 5 minute react-query `staleTime`
  (`apps/mobile/src/app/_layout.tsx`), so opening the app renders what is
  already in memory. New classes arrive because the *server* went and got
  them, not because the client polled.

## Video vs audio

YouTube has no such thing as an audio-only upload, so both tabs are fed by
the same channel and split by title. `youtube_sync_state.audio_title_pattern`
is a case-insensitive regex; a title that matches becomes an audio class,
everything else is a video class. It ships as:

```
(kirtan|bhajan|audio only|audio-only)
```

Change it without deploying anything:

```sql
update youtube_sync_state
set audio_title_pattern = '(kirtan|bhajan|japa|audio)';
```

`tag_rules` works the same way — `[[pattern, tag], ...]`, first match wins,
supplying the filter chip on the Classes screen.

**One consequence worth knowing.** An uploaded audio track in the Audio tab
is a real file in Supabase storage and plays through the shared
`expo-audio` player with the Now Playing bar. A YouTube-sourced audio class
is a YouTube video — there is no audio-file URL to hand to `expo-audio`, so
it opens the class detail screen and plays through YouTube's player
instead. Both kinds are listed on the Audio tab; the YouTube ones are under
a "From YouTube" heading. Existing uploaded tracks are untouched.

## Setup

In order. Steps 2 and 3 are the ones that are easy to forget and produce a
sync that runs and quietly finds nothing.

1. **Apply the migration** —
   `supabase/migrations/2026-08-09-add-youtube-class-sync.sql`, in the SQL
   editor. This is what sets the "from today" cutoff, so apply it on the
   day you want the cutoff to be.

2. **Get a YouTube Data API v3 key** — Google Cloud console, enable
   "YouTube Data API v3", create an API key, and restrict it to that one
   API. Read-only public data; it needs no OAuth and no channel ownership.

3. **Deploy the function and give it the key** — deploy
   `supabase/functions/sync-youtube-classes`, then set `YOUTUBE_API_KEY`
   under Project Settings -> Edge Functions -> Secrets. `SUPABASE_URL` and
   `SUPABASE_SERVICE_ROLE_KEY` are provided by the platform.

4. **Point it at the channel** — either the handle or the channel ID works:

   ```sql
   update youtube_sync_state set channel_id = '@YourChannelHandle';
   ```

5. **Schedule it** — enable the `pg_cron` and `pg_net` extensions, then run
   `supabase/youtube-sync-cron.sql`. Read the security note in that file
   first: it stores the service role key in Supabase Vault, and the edited
   copy must not be committed.

## Checking on it

The Classes screen shows a status strip **to admins only** — channel, when
it last succeeded, and the error if the last run failed. There is a "Sync
now" button next to it for when you have just published and do not want to
wait a quarter of an hour.

That strip exists because this feature fails silently by nature: when the
API key expires or the quota runs out, no new classes appear, which looks
exactly like a quiet week on the channel.

From SQL:

```sql
select channel_id, last_run_at, last_success_at, last_inserted_count, last_error
from youtube_sync_state;
```

## Notes

- Private, deleted and non-public videos are skipped rather than imported
  as dead rows.
- The unique index on `classes.youtube_id` plus an ignore-duplicates upsert
  means re-running the sync is safe and never overwrites a row an admin has
  hand-edited. The "Add class" form still works and marks its rows
  `source = 'manual'`.
- Deleting a class in the app deletes the row, not the video. If that video
  is still newer than `sync_since`, the next sync re-adds it — to remove
  something permanently, unlist it on YouTube.
- Quota: one `channels.list` plus one `playlistItems.list` per run is 2
  units, ~192/day at 15-minute intervals, against a 10,000/day default.
