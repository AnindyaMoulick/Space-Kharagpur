// Pulls new uploads from the ISKCON Kharagpur YouTube channel into the
// `classes` table, so a class published on YouTube shows up in the app on
// its own — no admin pasting video IDs, and no call to YouTube from the
// app itself.
//
// Deliberately dependency-free: everything here is `fetch` against
// PostgREST and the YouTube Data API. Importing supabase-js would mean a
// remote module resolving at deploy time, and this function needs to be
// deployable from a dashboard paste when the CLI is not available (which
// is how every other piece of this project's Supabase setup has had to be
// applied — see docs/follow-up.md).
//
// Environment (Project Settings -> Edge Functions -> Secrets):
//   YOUTUBE_API_KEY            YouTube Data API v3 key, restricted to that API
//   SUPABASE_URL               provided by the platform
//   SUPABASE_SERVICE_ROLE_KEY  provided by the platform
//
// Everything else — which channel, how video and audio are told apart,
// how far back to look — is in the `youtube_sync_state` row, so it can be
// changed without redeploying.

interface SyncState {
  channel_id: string | null;
  audio_title_pattern: string;
  tag_rules: [string, string][];
  sync_since: string;
}

interface SyncResult {
  status: "ok" | "not_configured";
  scanned: number;
  inserted: number;
  reached_cutoff: boolean;
  message?: string;
}

const YOUTUBE_API = "https://www.googleapis.com/youtube/v3";

// One page of the uploads playlist. 50 is the API maximum; a channel would
// have to publish more than 50 classes between two cron runs to need a
// second page, but paging is handled anyway so a long outage recovers
// rather than silently dropping the middle.
const PAGE_SIZE = 50;

// Guard against an unbounded walk if `sync_since` is ever set far in the
// past: 20 pages is 1000 videos, well past anything a 15-minute cron needs.
const MAX_PAGES = 20;

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

const SUPABASE_URL = env("SUPABASE_URL");
const SERVICE_ROLE_KEY = env("SUPABASE_SERVICE_ROLE_KEY");

function restHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    apikey: SERVICE_ROLE_KEY,
    Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

async function readState(): Promise<SyncState> {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/youtube_sync_state?id=eq.true&select=channel_id,audio_title_pattern,tag_rules,sync_since`,
    { headers: restHeaders() },
  );
  if (!response.ok) {
    throw new Error(`Reading youtube_sync_state failed: ${response.status} ${await response.text()}`);
  }
  const rows = (await response.json()) as SyncState[];
  const state = rows[0];
  if (!state) throw new Error("youtube_sync_state has no row — was the migration applied?");
  return state;
}

async function writeState(patch: Record<string, unknown>): Promise<void> {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/youtube_sync_state?id=eq.true`, {
    method: "PATCH",
    headers: restHeaders({ Prefer: "return=minimal" }),
    body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }),
  });
  if (!response.ok) {
    throw new Error(`Updating youtube_sync_state failed: ${response.status} ${await response.text()}`);
  }
}

async function youtube(path: string, params: Record<string, string>): Promise<Record<string, any>> {
  const query = new URLSearchParams({ ...params, key: env("YOUTUBE_API_KEY") });
  const response = await fetch(`${YOUTUBE_API}/${path}?${query}`);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    // The API's own error text is far more useful than the status alone —
    // quota exhaustion and a bad key are both 403 but need different fixes.
    const reason = body?.error?.message ?? `HTTP ${response.status}`;
    throw new Error(`YouTube ${path} failed: ${reason}`);
  }
  return body;
}

/**
 * A channel's "uploads" playlist holds every public video it has ever
 * posted, newest first. Resolving it once per run means the rest of the
 * sync is plain playlist paging, and it accepts either a channel ID
 * ("UC...") or a handle ("@name") so whoever configures this does not have
 * to go hunting for the ID.
 */
async function resolveUploadsPlaylistId(channelRef: string): Promise<string> {
  const params: Record<string, string> = { part: "contentDetails" };
  if (channelRef.startsWith("@")) {
    params.forHandle = channelRef;
  } else {
    params.id = channelRef;
  }

  const body = await youtube("channels", params);
  const uploads = body?.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploads) {
    throw new Error(
      `No channel found for "${channelRef}". Use the channel ID (starts with UC) or the handle (starts with @).`,
    );
  }
  return uploads as string;
}

function classify(title: string, state: SyncState): { kind: "video" | "audio"; tag: string | null } {
  const kind = new RegExp(state.audio_title_pattern, "i").test(title) ? "audio" : "video";

  let tag: string | null = null;
  for (const [pattern, candidate] of state.tag_rules ?? []) {
    if (new RegExp(pattern, "i").test(title)) {
      tag = candidate;
      break;
    }
  }

  return { kind, tag };
}

/**
 * Videos that are private, deleted or scheduled-but-unreleased still
 * appear as playlist items, with a placeholder title and no usable
 * publish date. Importing them would put dead rows and broken thumbnails
 * in front of every devotee.
 */
function isPlayable(item: Record<string, any>): boolean {
  const title: string = item?.snippet?.title ?? "";
  if (!item?.snippet?.resourceId?.videoId) return false;
  if (title === "Private video" || title === "Deleted video") return false;
  const privacy = item?.status?.privacyStatus;
  if (privacy && privacy !== "public") return false;
  return true;
}

async function insertClasses(rows: Record<string, unknown>[]): Promise<number> {
  if (rows.length === 0) return 0;

  // resolution=ignore-duplicates against the unique index on youtube_id:
  // a video already in the table (synced earlier, or added by hand before
  // this feature existed) is left exactly as it is, including any tag an
  // admin corrected manually.
  const response = await fetch(`${SUPABASE_URL}/rest/v1/classes?on_conflict=youtube_id`, {
    method: "POST",
    headers: restHeaders({ Prefer: "resolution=ignore-duplicates,return=representation" }),
    body: JSON.stringify(rows),
  });
  if (!response.ok) {
    throw new Error(`Inserting classes failed: ${response.status} ${await response.text()}`);
  }
  const inserted = (await response.json()) as unknown[];
  return inserted.length;
}

async function sync(): Promise<SyncResult> {
  const state = await readState();

  if (!state.channel_id) {
    return {
      status: "not_configured",
      scanned: 0,
      inserted: 0,
      reached_cutoff: false,
      message:
        "youtube_sync_state.channel_id is not set. Set it to the channel ID (UC...) or handle (@...) to start syncing.",
    };
  }

  const uploadsPlaylistId = await resolveUploadsPlaylistId(state.channel_id);
  const cutoff = new Date(state.sync_since).getTime();

  const candidates: Record<string, unknown>[] = [];
  let pageToken: string | undefined;
  let scanned = 0;
  let reachedCutoff = false;

  for (let page = 0; page < MAX_PAGES; page++) {
    const params: Record<string, string> = {
      part: "snippet,contentDetails,status",
      playlistId: uploadsPlaylistId,
      maxResults: String(PAGE_SIZE),
    };
    if (pageToken) params.pageToken = pageToken;

    const body = await youtube("playlistItems", params);
    const items: Record<string, any>[] = body?.items ?? [];

    for (const item of items) {
      scanned++;
      const publishedAt: string | undefined =
        item?.contentDetails?.videoPublishedAt ?? item?.snippet?.publishedAt;

      // The uploads playlist is newest-first, so the first item older than
      // the cutoff means every remaining item is older too. This is what
      // keeps the back catalogue out and keeps each run cheap.
      if (!publishedAt || new Date(publishedAt).getTime() < cutoff) {
        reachedCutoff = true;
        break;
      }

      if (!isPlayable(item)) continue;

      const title: string = item.snippet.title;
      const { kind, tag } = classify(title, state);

      candidates.push({
        title,
        tag,
        youtube_id: item.snippet.resourceId.videoId,
        kind,
        source: "youtube",
        youtube_published_at: publishedAt,
      });
    }

    pageToken = body?.nextPageToken;
    if (reachedCutoff || !pageToken) break;
  }

  const inserted = await insertClasses(candidates);
  return { status: "ok", scanned, inserted, reached_cutoff: reachedCutoff };
}

/**
 * Callable by the cron job (service role) and by an admin from the app's
 * "Sync now" button. A normal devotee gets 403 — a sync is cheap but it
 * spends YouTube API quota, so it is not something any signed-in user
 * should be able to hammer.
 */
async function isAuthorised(request: Request): Promise<boolean> {
  const authorization = request.headers.get("Authorization") ?? "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  if (!token) return false;
  if (token === SERVICE_ROLE_KEY) return true;

  // is_admin() reads auth.uid() from the caller's own JWT, so this asks
  // the database "is whoever sent this token an admin?" without this
  // function having to decode or trust the token itself.
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/is_admin`, {
    method: "POST",
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  if (!response.ok) return false;
  return (await response.json()) === true;
}

Deno.serve(async (request: Request) => {
  const json = (body: unknown, status: number) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });

  if (!(await isAuthorised(request))) {
    return json({ error: "Forbidden" }, 403);
  }

  try {
    const result = await sync();
    await writeState({
      last_run_at: new Date().toISOString(),
      last_success_at: new Date().toISOString(),
      last_inserted_count: result.inserted,
      last_error: null,
    });
    return json(result, 200);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // Best-effort: if the failure was the database itself, this write
    // fails too and there is nothing further to do but return the error.
    await writeState({ last_run_at: new Date().toISOString(), last_error: message }).catch(() => {});
    return json({ error: message }, 500);
  }
});
