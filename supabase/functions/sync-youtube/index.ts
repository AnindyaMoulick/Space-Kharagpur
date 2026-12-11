// Deno edge function — pulls the SPACE Kharagpur YouTube channel into the
// app's Classes section, so a new upload shows up there on its own:
//
//   * every public playlist on the channel            -> a `class_sections`
//     row, created on first sight (source = 'youtube'). Nothing has to be
//     mapped by hand any more; an admin pasting a playlist id still works
//     and those sections stay 'manual'.
//   * every video in a playlist-mapped section        -> a `classes` row
//     inside that section, carrying the section's category
//   * every other video on the channel's uploads playlist -> a `classes`
//     row with no section, listed under "Unsorted" for an admin to file
//   * every video in YOUTUBE_AUDIO_PLAYLIST_ID       -> an `audio_tracks`
//     row inside one folder mirroring that playlist (the Audio tab)
//
// Playlists are the only mapping mechanism: a video's section is never
// guessed from its title. A channel with no playlists still syncs — every
// video simply arrives unsorted.
//
// Nothing here deletes a section. A playlist that disappears from the
// channel leaves its section and its videos in place, for the same reason
// the removal diff below refuses an implausible drop: one bad API response
// must not be able to empty the app.
//
// Invoked one way only: an admin taps "Sync now" on the Video tab. There is
// no cron and nothing runs this on screen open, so the channel is exactly as
// current as the last tap. That is the deliberate trade for owning no
// pg_cron/pg_net/Vault surface at all.
//
// MIN_INTERVAL_MS survives as a guard against a double tap. The app always
// passes {"force": true}, so in normal use it never fires.
//
// Deploy: supabase functions deploy sync-youtube
// Secrets it needs (supabase secrets set ...):
//   YOUTUBE_API_KEY            — a YouTube Data API v3 key (Google Cloud
//                                 console → APIs & Services → Credentials;
//                                 enable "YouTube Data API v3" on the
//                                 project first). Server-side only — it is
//                                 never shipped in the app bundle.
//   YOUTUBE_CHANNEL_ID         — the channel's UC... id (not the @handle).
//   YOUTUBE_AUDIO_PLAYLIST_ID  — optional. The PL... id of the playlist
//                                 whose items become Audio-tab tracks.
//                                 Unset = video sync only.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected automatically.
//
// Quota: one run costs ~1 unit per 50 videos fetched, per playlist walked,
// plus ~1 per 50 playlists to list them, plus 1 to resolve the uploads
// playlist the very first time (cached in youtube_sync_state afterwards).
// A 500-video channel with a dozen playlists is on the order of 40 units
// per tap, against a default of 10,000 units/day — which is why nothing
// here counts units or caps depth.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.111.0";

const YOUTUBE_API = "https://www.googleapis.com/youtube/v3";

/** A run this soon after the previous one is skipped unless force is set. */
const MIN_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Rows per insert/upsert request. Descriptions are now carried on every
 * row, so a 1,000-video backfill in one request would be several megabytes
 * of JSON — past what PostgREST will accept, and a single failure that
 * loses the whole run.
 */
const WRITE_CHUNK = 200;

/**
 * At most this many "new class" pushes per run. The cap is what stops a
 * bulk playlist import — an admin adding a 40-video playlist to the channel
 * — from putting 40 notifications on every device at once.
 */
const PUSH_CAP = 3;

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
/** Expo's push API caps a single request at 100 messages. */
const PUSH_CHUNK_SIZE = 100;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    out.push(items.slice(start, start + size));
  }
  return out;
}

interface PlaylistItem {
  videoId: string;
  title: string;
  publishedAt: string;
}

/** A class_sections row that mirrors a YouTube playlist. */
interface MappedSection {
  id: string;
  category: string;
  youtube_playlist_id: string;
}

/** One public playlist on the channel, as playlists.list describes it. */
interface ChannelPlaylist {
  id: string;
  title: string;
  /** How many videos YouTube says it holds — reported, never trusted as the list. */
  itemCount: number;
}

/** A class_sections row as the discovery pass needs to see it. */
interface ExistingSection {
  id: string;
  name: string;
  category: string;
  position: number;
  youtube_playlist_id: string | null;
  source: string;
  created_at: string;
  updated_at: string;
}

/** A parsed description chapter: seconds into the video, and its label. */
interface Chapter {
  t: number;
  label: string;
}

/** What videos.list adds on top of what the playlist walk already knew. */
interface VideoMetadata {
  description: string;
  durationS: number;
  thumbUrl: string | null;
  viewCount: number;
  publishedAt: string | null;
  isShort: boolean;
  chaptersAuto: Chapter[];
}

/** What the channel says a video should look like on this run. */
interface DesiredClass {
  title: string;
  publishedAt: string;
  sectionId: string | null;
  category: string | null;
  metadata: VideoMetadata | null;
}

/**
 * The columns of an already-synced `classes` row this reconciliation needs.
 *
 * Wider than it looks like it needs to be, because the write is an upsert:
 * an upsert replaces the whole row, so every column not in the payload is
 * nulled. Anything an admin owns — hidden, position, created_by,
 * chapters_manual — has to be read here and written back untouched.
 */
interface ExistingClass {
  id: string;
  youtube_id: string;
  title: string;
  removed_at: string | null;
  section_id: string | null;
  category: string | null;
  position: number;
  hidden: boolean;
  created_by: string | null;
  notified: boolean;
  chapters_manual: Chapter[] | null;
  created_at: string;
  updated_at: string;
}

interface YoutubePlaylistItemsResponse {
  nextPageToken?: string;
  items?: Array<{
    snippet?: {
      title?: string;
      publishedAt?: string;
      resourceId?: { kind?: string; videoId?: string };
    };
    contentDetails?: { videoId?: string; videoPublishedAt?: string };
  }>;
}

// Private/removed videos stay in a playlist as tombstones with these exact
// titles and no usable metadata — inserting them would put dead rows in
// the app, so they're dropped.
const TOMBSTONE_TITLES = new Set(["Private video", "Deleted video"]);

async function youtubeGet<T>(path: string, params: Record<string, string>, apiKey: string): Promise<T> {
  const query = new URLSearchParams({ ...params, key: apiKey });
  const response = await fetch(`${YOUTUBE_API}/${path}?${query}`);
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`YouTube ${path} failed (${response.status}): ${body.slice(0, 300)}`);
  }
  return (await response.json()) as T;
}

/** Resolves a channel's "uploads" playlist — the playlist every upload lands in automatically. */
async function fetchUploadsPlaylistId(channelId: string, apiKey: string): Promise<string> {
  const data = await youtubeGet<{
    items?: Array<{ contentDetails?: { relatedPlaylists?: { uploads?: string } } }>;
  }>("channels", { part: "contentDetails", id: channelId }, apiKey);
  const uploads = data.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploads) throw new Error(`No uploads playlist for channel ${channelId} — is the id correct?`);
  return uploads;
}

interface YoutubePlaylistsResponse {
  nextPageToken?: string;
  items?: Array<{
    id?: string;
    snippet?: { title?: string };
    contentDetails?: { itemCount?: number };
  }>;
}

/**
 * Every public playlist on the channel, all pages of it.
 *
 * playlists.list with an API key sees exactly what a logged-out visitor
 * sees, so a private or unlisted playlist is simply absent — there is no
 * way to ask for one, and nothing here tries.
 *
 * maxResults is 50 because that is the endpoint's maximum; a channel with
 * more playlists than that pages through them, same as the item walk below.
 */
async function fetchChannelPlaylists(
  channelId: string,
  apiKey: string,
): Promise<ChannelPlaylist[]> {
  const playlists: ChannelPlaylist[] = [];
  let pageToken: string | undefined;

  for (;;) {
    const params: Record<string, string> = {
      part: "snippet,contentDetails",
      channelId,
      maxResults: "50",
    };
    if (pageToken) params.pageToken = pageToken;

    const data = await youtubeGet<YoutubePlaylistsResponse>("playlists", params, apiKey);
    for (const item of data.items ?? []) {
      const title = item.snippet?.title?.trim();
      if (!item.id || !title) continue;
      playlists.push({ id: item.id, title, itemCount: item.contentDetails?.itemCount ?? 0 });
    }

    pageToken = data.nextPageToken;
    if (!pageToken) break;
  }

  return playlists;
}

/**
 * Category slugs from CLASS_CATEGORIES (packages/api/src/types.ts), matched
 * against a *playlist's* title.
 *
 * This is not the "never guess a section from a title" rule being bent: that
 * rule is about videos, and it still holds — a video's section comes from
 * the playlist it is in, never from what it is called. This decides only
 * which heading a newly discovered playlist first appears under, it runs
 * once at creation and never again, and an admin can move the section
 * afterwards. Anything unrecognised lands in 'other' rather than being
 * guessed at harder.
 */
const CATEGORY_RULES: Array<[RegExp, string]> = [
  [/bhagavad[\s-]*gita|\bgita\b|\bbg\s*\d/i, "bhagavad_gita"],
  [/bhagavatam|srimad|\bsb\s*\d/i, "bhagavatam"],
];

function guessCategory(playlistTitle: string): string {
  for (const [pattern, category] of CATEGORY_RULES) {
    if (pattern.test(playlistTitle)) return category;
  }
  return "other";
}

/**
 * Turns the channel's playlists into sections, and returns how many were
 * created and how many were renamed to follow their playlist.
 *
 * Three cases, in order:
 *
 *   1. a section already points at this playlist — left alone, except that
 *      a 'youtube' section nobody has edited follows the playlist's title;
 *   2. a section an admin made carries the same name in the same category
 *      but no playlist id — that section *adopts* the playlist rather than
 *      a near-duplicate being created beside it. This is what makes the
 *      first run after this change quiet for a project whose admin had
 *      already typed "Chapter 1" by hand;
 *   3. otherwise a new section is created.
 *
 * The audio playlist is skipped: its items are Audio-tab tracks, and a
 * section holding the same recordings as videos would be the same playlist
 * appearing twice in the app.
 *
 * Nothing here deletes. A playlist removed from the channel leaves its
 * section standing with whatever videos it holds — emptying the app on the
 * strength of one API response is the failure this sync guards against
 * everywhere else, and it would be no better here.
 */
async function discoverPlaylistSections(
  supabase: ReturnType<typeof createClient>,
  playlists: ChannelPlaylist[],
  audioPlaylistId: string | undefined,
): Promise<{ added: number; renamed: number }> {
  const { data: sections, error } = await supabase
    .from("class_sections")
    .select("id, name, category, position, youtube_playlist_id, source, created_at, updated_at");
  if (error) throw error;

  const rows = (sections ?? []) as ExistingSection[];
  const byPlaylist = new Map(
    rows.filter((row) => row.youtube_playlist_id).map((row) => [row.youtube_playlist_id!, row]),
  );
  // The (category, lower(name)) unique index means this key is what an
  // insert would collide on, so it is what gets checked before inserting.
  const byName = new Map(rows.map((row) => [`${row.category}|${row.name.toLowerCase()}`, row]));

  // Highest position in each category, so newly discovered sections land
  // after whatever an admin has already ordered rather than on top of it.
  const maxPosition = new Map<string, number>();
  for (const row of rows) {
    maxPosition.set(row.category, Math.max(maxPosition.get(row.category) ?? 0, row.position ?? 0));
  }

  let added = 0;
  let renamed = 0;

  for (const playlist of playlists) {
    if (audioPlaylistId && playlist.id === audioPlaylistId) continue;

    const mapped = byPlaylist.get(playlist.id);
    if (mapped) {
      // Same "has a human touched this row" test the class rows use: both
      // app mutations stamp updated_at with now(), so still-equal means no.
      const untouched = mapped.updated_at === mapped.created_at;
      if (mapped.source === "youtube" && untouched && mapped.name !== playlist.title) {
        // Deliberately not stamping updated_at — that would mark the row
        // as admin-edited and freeze its name against every later rename.
        const { error: renameError } = await supabase
          .from("class_sections")
          .update({ name: playlist.title })
          .eq("id", mapped.id);
        // A rename that collides with another section in the same category
        // is not worth failing a whole sync over; the section keeps its
        // current name and the videos still file correctly.
        if (!renameError) renamed += 1;
      }
      continue;
    }

    const category = guessCategory(playlist.title);
    const adoptable = byName.get(`${category}|${playlist.title.toLowerCase()}`);
    if (adoptable) {
      // Only an unmapped section can adopt: one already pointing at another
      // playlist keeps it, and this playlist falls through to a new section
      // under a disambiguated name below.
      if (!adoptable.youtube_playlist_id) {
        const { error: adoptError } = await supabase
          .from("class_sections")
          .update({ youtube_playlist_id: playlist.id })
          .eq("id", adoptable.id);
        if (adoptError) throw adoptError;
        adoptable.youtube_playlist_id = playlist.id;
        byPlaylist.set(playlist.id, adoptable);
        continue;
      }
    }

    // Two different playlists genuinely called the same thing. The id's
    // tail is enough to tell them apart, and an admin can rename either.
    const name = adoptable ? `${playlist.title} (${playlist.id.slice(-4)})` : playlist.title;
    const position = (maxPosition.get(category) ?? 0) + 1;

    const { data: created, error: insertError } = await supabase
      .from("class_sections")
      .insert({
        name,
        category,
        position,
        youtube_playlist_id: playlist.id,
        source: "youtube",
      })
      .select("id, name, category, position, youtube_playlist_id, source, created_at, updated_at")
      .single();
    // A unique violation here means another section already holds this name
    // or this playlist — a race with an admin creating one by hand, or two
    // playlists whose disambiguated names still collided. Skip that one
    // playlist rather than failing a run that is also pulling in videos;
    // the next tap will pick it up. Any other error is real and is thrown.
    if (insertError) {
      if ((insertError as { code?: string }).code === "23505") continue;
      throw insertError;
    }

    const row = created as unknown as ExistingSection;
    byPlaylist.set(playlist.id, row);
    byName.set(`${category}|${name.toLowerCase()}`, row);
    maxPosition.set(category, position);
    added += 1;
  }

  return { added, renamed };
}

/**
 * Walks a playlist to exhaustion — every page, however far back the channel
 * goes. There is no page cap: a cap silently truncates the channel at its N
 * most recent videos, and nobody notices until an older class is missing.
 * That makes the first ordinary sync the backfill, with no separate script.
 */
async function fetchPlaylistItems(playlistId: string, apiKey: string): Promise<PlaylistItem[]> {
  const items: PlaylistItem[] = [];
  let pageToken: string | undefined;

  for (;;) {
    const params: Record<string, string> = {
      part: "snippet,contentDetails",
      playlistId,
      maxResults: "50",
    };
    if (pageToken) params.pageToken = pageToken;

    const data = await youtubeGet<YoutubePlaylistItemsResponse>("playlistItems", params, apiKey);
    for (const item of data.items ?? []) {
      const videoId = item.contentDetails?.videoId ?? item.snippet?.resourceId?.videoId;
      const title = item.snippet?.title?.trim();
      if (!videoId || !title || TOMBSTONE_TITLES.has(title)) continue;
      if (item.snippet?.resourceId?.kind && item.snippet.resourceId.kind !== "youtube#video") continue;
      items.push({
        videoId,
        title,
        // videoPublishedAt is when the video went live; snippet.publishedAt
        // is when it was added to the playlist. The former is what belongs
        // on created_at, with the latter as a fallback.
        publishedAt:
          item.contentDetails?.videoPublishedAt ?? item.snippet?.publishedAt ?? new Date().toISOString(),
      });
    }

    pageToken = data.nextPageToken;
    if (!pageToken) break;
  }

  return items;
}

/**
 * YouTube's ISO-8601 duration ("PT1H2M3S", "P1DT30S") to whole seconds.
 * Live streams that never ended report "P0D", which parses to 0.
 */
function parseIsoDuration(value: string | undefined): number {
  if (!value) return 0;
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value);
  if (!match) return 0;
  const [, days, hours, minutes, seconds] = match;
  return (
    Number(days ?? 0) * 86400 +
    Number(hours ?? 0) * 3600 +
    Number(minutes ?? 0) * 60 +
    Number(seconds ?? 0)
  );
}

const CHAPTER_LINE = /^\s*(?:\[|\()?(\d{1,2}:)?(\d{1,2}):(\d{2})(?:\]|\))?\s*[-–—:|]?\s*(.+)$/;

/**
 * Chapters out of a description, by YouTube's own rule — transcribed from
 * the technical spec and not to be "improved": the app's chapters have to
 * agree with what YouTube itself shows under the same video.
 *
 * The rule: the first timestamp must be 0:00, there must be at least three,
 * and each must start at least 10 seconds after the one before. Any
 * violation returns no chapters at all rather than a partial list — a
 * half-parsed list would put a scrubber segment in the wrong place, which
 * is worse than showing none.
 */
function parseChapters(description: string, durationS: number): Chapter[] {
  const out: Chapter[] = [];
  for (const line of description.split("\n")) {
    const match = CHAPTER_LINE.exec(line);
    if (!match) continue;
    const t =
      Number(match[1]?.slice(0, -1) ?? 0) * 3600 + Number(match[2]) * 60 + Number(match[3]);
    const label = match[4].trim();
    if (t <= durationS && label) out.push({ t, label });
  }
  if (out.length < 3 || out[0].t !== 0) return [];
  for (let i = 1; i < out.length; i += 1) {
    if (out[i].t - out[i - 1].t < 10) return [];
  }
  return out;
}

interface YoutubeVideosResponse {
  items?: Array<{
    id?: string;
    snippet?: {
      description?: string;
      publishedAt?: string;
      thumbnails?: Record<string, { url?: string } | undefined>;
    };
    contentDetails?: { duration?: string };
    statistics?: { viewCount?: string };
  }>;
}

/**
 * videos.list for every id the playlist walk found, 50 at a time — the
 * per-call maximum, and 1 quota unit per call however many ids it carries.
 *
 * playlistItems.list returns none of this: no duration (the only reliable
 * Shorts signal), no description (where chapters live), no view count, no
 * real thumbnail set. That is why this call is not optional.
 */
async function fetchVideoMetadata(
  videoIds: string[],
  apiKey: string,
): Promise<Map<string, VideoMetadata>> {
  const byId = new Map<string, VideoMetadata>();

  for (let start = 0; start < videoIds.length; start += 50) {
    const batch = videoIds.slice(start, start + 50);
    const data = await youtubeGet<YoutubeVideosResponse>(
      "videos",
      { part: "snippet,contentDetails,statistics", id: batch.join(",") },
      apiKey,
    );

    for (const item of data.items ?? []) {
      if (!item.id) continue;
      const description = item.snippet?.description ?? "";
      const durationS = parseIsoDuration(item.contentDetails?.duration);
      const thumbnails = item.snippet?.thumbnails ?? {};
      byId.set(item.id, {
        description,
        durationS,
        // maxres exists only when the uploader supplied a big enough
        // thumbnail; high (480x360) is the largest guaranteed one.
        thumbUrl: thumbnails.maxres?.url ?? thumbnails.high?.url ?? null,
        viewCount: Number(item.statistics?.viewCount ?? 0),
        publishedAt: item.snippet?.publishedAt ?? null,
        // The duration rule alone. The spec's HEAD youtube.com/shorts/{id}
        // check for the 60-180s grey zone is deliberately not implemented:
        // it is a refinement, and it costs one request per video.
        isShort: durationS > 0 && durationS <= 60,
        chaptersAuto: parseChapters(description, durationS),
      });
    }
  }

  return byId;
}

interface ExpoPushTicket {
  status: "ok" | "error";
  details?: { error?: string };
}

/**
 * Notifies opted-in devotees about newly arrived classes, and returns how
 * many pushes went out.
 *
 * Three guards stand between this and a notification storm, and all three
 * are deliberate — the failure mode here is 800 notifications on every
 * device at once, which is not something an apology fixes:
 *
 *   1. every row that existed before the `notified` column was added was
 *      backdated to true by the migration;
 *   2. a **backfill run sends nothing** — when the project has never had a
 *      successful sync, or when this run brought in more than the cap, the
 *      rows are marked notified without a send;
 *   3. what remains is capped at PUSH_CAP per run, newest first.
 *
 * Shorts and admin-hidden rows never notify.
 *
 * Failures are swallowed: the videos are already in the database, and a
 * push outage is not a reason to fail a sync an admin is watching.
 */
async function sendNewClassPush(
  supabase: ReturnType<typeof createClient>,
  isBackfill: boolean,
): Promise<number> {
  const { data: pending, error: pendingError } = await supabase
    .from("classes")
    .select("id, title")
    .eq("notified", false)
    .eq("is_short", false)
    .eq("hidden", false)
    .order("created_at", { ascending: false })
    .limit(isBackfill ? 1000 : PUSH_CAP);
  if (pendingError || !pending || pending.length === 0) return 0;

  const ids = (pending as Array<{ id: string; title: string }>).map((row) => row.id);

  // A backfill marks and stays silent. So does a run that brought in more
  // than the cap — that is a bulk import, not news.
  if (isBackfill) {
    await supabase.from("classes").update({ notified: true }).in("id", ids);
    return 0;
  }

  const { data: recipients, error: recipientsError } = await supabase
    .from("device_push_tokens")
    .select("expo_push_token, devotees!inner(class_notifications_enabled)")
    .eq("devotees.class_notifications_enabled", true);
  if (recipientsError) return 0;

  const tokens = [
    ...new Set(
      ((recipients ?? []) as Array<{ expo_push_token: string }>).map((row) => row.expo_push_token),
    ),
  ];

  // Nobody to tell. The rows are still marked, so they don't queue up and
  // fire at whoever installs the app next week.
  if (tokens.length === 0) {
    await supabase.from("classes").update({ notified: true }).in("id", ids);
    return 0;
  }

  const messages = (pending as Array<{ id: string; title: string }>).flatMap((row) =>
    tokens.map((to) => ({
      to,
      title: "New class 🎥",
      body: row.title,
      sound: "default",
      data: { classId: row.id, url: `space-kharagpur://classes/video/${row.id}` },
    })),
  );

  const invalidTokens: string[] = [];
  let sent = 0;

  for (const batch of chunk(messages, PUSH_CHUNK_SIZE)) {
    try {
      const response = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(batch),
      });
      const result = await response.json();
      const tickets: ExpoPushTicket[] = result.data ?? [];
      tickets.forEach((ticket, index) => {
        if (ticket.status === "ok") sent += 1;
        else if (ticket.details?.error === "DeviceNotRegistered") {
          invalidTokens.push(batch[index].to);
        }
      });
    } catch {
      // Keep going: a failed chunk should not cost the rest of them.
    }
  }

  // Marked either way. A row left unnotified because Expo was down would
  // fire on the next tap, days later, as though it were new.
  await supabase.from("classes").update({ notified: true }).in("id", ids);

  if (invalidTokens.length > 0) {
    // Best-effort prune of tokens Expo says are dead (app uninstalled).
    await supabase.from("device_push_tokens").delete().in("expo_push_token", invalidTokens);
  }

  return sent;
}

/** Playlist title, used to name the audio folder on first sync. Falls back if the lookup fails. */
async function fetchPlaylistTitle(playlistId: string, apiKey: string): Promise<string> {
  try {
    const data = await youtubeGet<{ items?: Array<{ snippet?: { title?: string } }> }>(
      "playlists",
      { part: "snippet", id: playlistId },
      apiKey,
    );
    return data.items?.[0]?.snippet?.title?.trim() || "YouTube Audio";
  } catch {
    return "YouTube Audio";
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const apiKey = Deno.env.get("YOUTUBE_API_KEY");
  const channelId = Deno.env.get("YOUTUBE_CHANNEL_ID");
  const audioPlaylistId = Deno.env.get("YOUTUBE_AUDIO_PLAYLIST_ID");
  if (!apiKey || !channelId) {
    return new Response(
      JSON.stringify({ error: "YOUTUBE_API_KEY and YOUTUBE_CHANNEL_ID must be set" }),
      { status: 500, headers: { "content-type": "application/json" } },
    );
  }

  let force = false;
  try {
    const body = await req.json();
    force = body?.force === true;
  } catch {
    // No body / not JSON — e.g. a hand-rolled curl. Defaults are fine.
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  const { data: state } = await supabase
    .from("youtube_sync_state")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  if (!force && state?.last_run_at) {
    const elapsed = Date.now() - new Date(state.last_run_at).getTime();
    if (elapsed < MIN_INTERVAL_MS) {
      return new Response(
        JSON.stringify({ skipped: true, reason: "synced recently", last_run_at: state.last_run_at }),
        { headers: { "content-type": "application/json" } },
      );
    }
  }

  // Claimed up front, before any YouTube call: two callers arriving
  // together then see a fresh last_run_at and the loser skips out, instead
  // of both fetching and racing to insert the same videos.
  await supabase
    .from("youtube_sync_state")
    .upsert({ id: 1, last_run_at: new Date().toISOString(), last_status: "running" });

  let videosAdded = 0;
  // Re-filed or renamed, not inserted. Reported to the caller so the app can
  // refresh its lists, but not stored in youtube_sync_state — that table
  // records what the channel gained, and an update isn't news.
  let videosUpdated = 0;
  let audioAdded = 0;
  /** Rows the channel stopped listing this run. */
  let videosRemoved = 0;
  /** Channel playlists that had no section until this run. */
  let sectionsAdded = 0;
  /** Sync-created sections whose playlist was renamed on YouTube. */
  let sectionsRenamed = 0;
  /** Set when the removal diff looked implausible and was refused. */
  let reconciliationSkipped: string | null = null;

  try {
    const uploadsPlaylistId =
      state?.uploads_playlist_id ?? (await fetchUploadsPlaylistId(channelId, apiKey));

    // ---- Video tab -------------------------------------------------

    // Every public playlist on the channel becomes a section, without an
    // admin having to paste an id anywhere. This runs before the section
    // read below, so a playlist discovered on this run is filled on this
    // run rather than the next one.
    const channelPlaylists = await fetchChannelPlaylists(channelId, apiKey);
    const discovered = await discoverPlaylistSections(supabase, channelPlaylists, audioPlaylistId);
    sectionsAdded = discovered.added;
    sectionsRenamed = discovered.renamed;

    // Sections pointed at a playlist — the ones just discovered and any an
    // admin mapped by hand. Walked before the uploads playlist so a video
    // in one of them arrives already filed; anything only on uploads falls
    // through to "Unsorted".
    const { data: mappedSections, error: sectionsError } = await supabase
      .from("class_sections")
      .select("id, category, youtube_playlist_id")
      .not("youtube_playlist_id", "is", null);
    if (sectionsError) throw sectionsError;

    // videoId -> what the channel says this video should look like.
    const desired = new Map<string, DesiredClass>();

    for (const section of (mappedSections ?? []) as MappedSection[]) {
      const items = await fetchPlaylistItems(section.youtube_playlist_id, apiKey);
      for (const item of items) {
        // First playlist wins if a video sits in two of them — one video,
        // one place in the app, and re-running the sync keeps picking the
        // same one because sections come back in a stable order.
        if (desired.has(item.videoId)) continue;
        desired.set(item.videoId, {
          title: item.title,
          publishedAt: item.publishedAt,
          sectionId: section.id,
          category: section.category,
          metadata: null,
        });
      }
    }

    const uploads = await fetchPlaylistItems(uploadsPlaylistId, apiKey);
    for (const item of uploads) {
      if (desired.has(item.videoId)) continue;
      desired.set(item.videoId, {
        title: item.title,
        publishedAt: item.publishedAt,
        sectionId: null,
        category: null,
        metadata: null,
      });
    }

    // One videos.list pass over the whole set, after the playlists are
    // merged rather than per playlist — a video in a mapped playlist is
    // also on uploads, and fetching it twice would double the cost of the
    // one call that scales with channel size.
    const metadataById = await fetchVideoMetadata(Array.from(desired.keys()), apiKey);
    for (const [videoId, want] of desired) {
      want.metadata = metadataById.get(videoId) ?? null;
    }

    if (desired.size > 0) {
      // Every synced row ever inserted, hidden ones included — that's what
      // makes an admin's "Delete" on a synced class stick, and it's the
      // whole of the duplicate prevention: an id already here is updated,
      // never inserted again. Manual rows are deliberately not consulted:
      // if an admin pasted a video by hand and the sync later picks the
      // same one up, the duplicate is visible and deletable, whereas
      // silently skipping it would make the sync look broken to whoever
      // didn't know about the manual row.
      const { data: existing, error: existingError } = await supabase
        .from("classes")
        .select(
          "id, youtube_id, title, section_id, category, position, hidden, created_by, notified, chapters_manual, removed_at, created_at, updated_at",
        )
        .eq("source", "youtube");
      if (existingError) throw existingError;

      const known = new Map<string, ExistingClass>(
        ((existing ?? []) as ExistingClass[]).map((row) => [row.youtube_id, row]),
      );

      const fresh: Array<Record<string, unknown>> = [];
      const refreshed: Array<Record<string, unknown>> = [];

      for (const [videoId, want] of desired) {
        const row = known.get(videoId);
        const meta = want.metadata;

        // Metadata columns are only written when videos.list actually
        // answered for this id. A video that went private between the
        // playlist walk and the metadata call comes back missing, and
        // writing zeroes for it would blank a good row.
        const metaColumns = meta
          ? {
              description: meta.description,
              duration_s: meta.durationS,
              thumb_url: meta.thumbUrl,
              view_count: meta.viewCount,
              published_at: meta.publishedAt,
              is_short: meta.isShort,
              chapters_auto: meta.chaptersAuto,
            }
          : {};

        if (!row) {
          fresh.push({
            title: want.title,
            youtube_id: videoId,
            section_id: want.sectionId,
            category: want.category,
            source: "youtube",
            // The video's publish time, not the insert time, so listings
            // ordered by created_at interleave synced and manual classes
            // in true chronological order. updated_at matches it on
            // purpose — see the "untouched" test below.
            created_at: want.publishedAt,
            updated_at: want.publishedAt,
            ...metaColumns,
          });
          continue;
        }

        // A section change is only applied when the row is unfiled or was
        // filed by an earlier sync run — a video an admin moved into a
        // hand-made section stays where they put it, and re-running this
        // never undoes their work.
        const currentIsSyncOwned =
          row.section_id === null ||
          (mappedSections ?? []).some((section: MappedSection) => section.id === row.section_id);
        const refiles =
          want.sectionId !== null && currentIsSyncOwned && row.section_id !== want.sectionId;

        // A title renamed on YouTube is worth mirroring, but not over an
        // admin's own edit. updated_at still equal to created_at means no
        // admin has ever saved this row (both mutations in the app stamp
        // updated_at with now()), so it's safe to refresh.
        const untouched = row.updated_at === row.created_at;
        const renames = untouched && row.title !== want.title;

        // Every column, every time — an upsert writes the whole row, so a
        // column left out of this object is not "unchanged", it is null.
        // The admin-owned ones (position, hidden, created_by,
        // chapters_manual) are therefore carried through verbatim, as are
        // created_at and updated_at.
        //
        // updated_at in particular must never be stamped with now() here.
        // view_count changes on almost every run, so this path now writes
        // to nearly every synced row every time; stamping updated_at would
        // mark all of them "edited by a human" and freeze their titles
        // permanently. There is no trigger on `classes` doing it either
        // (checked in supabase/schema.sql) — this write site is the whole
        // of it.
        refreshed.push({
          id: row.id,
          title: renames ? want.title : row.title,
          youtube_id: row.youtube_id,
          section_id: refiles ? want.sectionId : row.section_id,
          category: refiles ? want.category : row.category,
          position: row.position,
          source: "youtube",
          hidden: row.hidden,
          created_by: row.created_by,
          notified: row.notified,
          chapters_manual: row.chapters_manual,
          // The channel is listing it, so whatever happened before, it is
          // here now — an unlisted video made public again comes back
          // rather than staying marked as removed.
          removed_at: null,
          created_at: row.created_at,
          updated_at: row.updated_at,
          ...metaColumns,
        });

        if (refiles || renames) videosUpdated += 1;
      }

      for (const batch of chunk(fresh, WRITE_CHUNK)) {
        const { error: insertError } = await supabase.from("classes").insert(batch);
        if (insertError) throw insertError;
      }
      videosAdded = fresh.length;

      // A few round trips for every existing row, keyed on the primary key.
      // Not onConflict: "youtube_id" — the unique index behind that is
      // partial (where source = 'youtube'), and PostgREST emits no matching
      // where clause, so Postgres cannot infer it. See the note in
      // supabase/migrations/2026-08-12-video-metadata.sql.
      //
      // videosUpdated counts the rows whose *section or title* changed, not
      // the length of this array: view counts move constantly and "1,412
      // videos updated" after every tap would be noise, not news.
      for (const batch of chunk(refreshed, WRITE_CHUNK)) {
        const { error: upsertError } = await supabase.from("classes").upsert(batch);
        if (upsertError) throw upsertError;
      }

      // ---- Removed videos ------------------------------------------
      //
      // Anything the app has that the channel no longer lists. Marked with
      // removed_at, never with `hidden` — an admin's delete and an upstream
      // deletion are different facts (see the migration's note).
      //
      // The guard is the whole point of this block. A transient API failure
      // that answers with an empty or short playlist must never be read as
      // "the channel deleted everything": that would empty the app in one
      // tap, and the next tap would put it all back, having lost every
      // removed_at in between. So a diff that claims a large fraction of
      // the library disappeared is refused rather than applied — a real
      // mass deletion is rare enough to be worth a manual look, and the
      // sync says so in its response.
      const vanished = ((existing ?? []) as ExistingClass[]).filter(
        (row) => row.removed_at === null && !desired.has(row.youtube_id),
      );
      const suspiciousCount = Math.max(10, Math.floor(known.size * 0.2));

      if (vanished.length > suspiciousCount) {
        reconciliationSkipped = `${vanished.length} of ${known.size} synced videos were missing from the channel this run — too many to be a normal removal, so nothing was marked. Re-run the sync; if it says the same thing twice, they really are gone.`;
      } else if (vanished.length > 0) {
        const removedAt = new Date().toISOString();
        for (const batch of chunk(vanished.map((row) => row.id), WRITE_CHUNK)) {
          const { error: removeError } = await supabase
            .from("classes")
            .update({ removed_at: removedAt })
            .in("id", batch);
          if (removeError) throw removeError;
        }
        videosRemoved = vanished.length;
      }
    }

    // ---- Audio tab -------------------------------------------------
    if (audioPlaylistId) {
      const { data: folder, error: folderError } = await supabase
        .from("audio_folders")
        .select("id")
        .eq("youtube_playlist_id", audioPlaylistId)
        .maybeSingle();
      if (folderError) throw folderError;

      let folderId = folder?.id as string | undefined;
      if (!folderId) {
        const name = await fetchPlaylistTitle(audioPlaylistId, apiKey);
        const { data: created, error: createError } = await supabase
          .from("audio_folders")
          .insert({ name, source: "youtube", youtube_playlist_id: audioPlaylistId })
          .select("id")
          .single();
        if (createError) throw createError;
        folderId = created.id as string;
      }

      const audioItems = await fetchPlaylistItems(audioPlaylistId, apiKey);
      if (audioItems.length > 0) {
        const { data: existingAudio, error: existingAudioError } = await supabase
          .from("audio_tracks")
          .select("youtube_id")
          .eq("source", "youtube");
        if (existingAudioError) throw existingAudioError;

        const knownAudio = new Set(
          (existingAudio ?? [])
            .map((row: { youtube_id: string | null }) => row.youtube_id)
            .filter((id): id is string => Boolean(id)),
        );
        const freshAudio = audioItems.filter((item) => !knownAudio.has(item.videoId));

        if (freshAudio.length > 0) {
          const { error: insertAudioError } = await supabase.from("audio_tracks").insert(
            freshAudio.map((item) => ({
              title: item.title,
              folder_id: folderId,
              // storage_path stays null — a synced track has no file of its
              // own, it streams from YouTube (audio_tracks_playable_check).
              youtube_id: item.videoId,
              source: "youtube",
              created_at: item.publishedAt,
            })),
          );
          if (insertAudioError) throw insertAudioError;
          audioAdded = freshAudio.length;
        }
      }
    }

    // A backfill is either the first successful run on this project, or a
    // run that brought in more than a notification's worth of videos at
    // once. Both mark and stay silent; see sendNewClassPush.
    const isBackfill = !state?.last_success_at || videosAdded > PUSH_CAP;
    const pushesSent = await sendNewClassPush(supabase, isBackfill);

    const now = new Date().toISOString();
    await supabase.from("youtube_sync_state").upsert({
      id: 1,
      uploads_playlist_id: uploadsPlaylistId,
      last_run_at: now,
      last_success_at: now,
      last_status: "ok",
      last_error: null,
      videos_added: videosAdded,
      audio_added: audioAdded,
    });

    return new Response(
      JSON.stringify({
        ok: true,
        videos_added: videosAdded,
        videos_updated: videosUpdated,
        audio_added: audioAdded,
        videos_removed: videosRemoved,
        sections_added: sectionsAdded,
        sections_renamed: sectionsRenamed,
        playlists_seen: channelPlaylists.length,
        pushes_sent: pushesSent,
        reconciliation_skipped: reconciliationSkipped,
      }),
      { headers: { "content-type": "application/json" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await supabase.from("youtube_sync_state").upsert({
      id: 1,
      last_run_at: new Date().toISOString(),
      last_status: "error",
      last_error: message.slice(0, 500),
    });
    // 200, not 5xx: invoke() surfaces a non-2xx as a thrown FunctionsError
    // with no body, which would cost the admin who tapped the one thing
    // they need — the reason. The failure is also recorded in
    // youtube_sync_state.last_error for whoever's debugging later.
    return new Response(JSON.stringify({ ok: false, error: message }), {
      headers: { "content-type": "application/json" },
    });
  }
});
