/**
 * YouTube Data API v3, read-only, from the device. Only the playlistItems
 * and videos endpoints are used (1 quota unit a call); never search, which
 * costs 100.
 *
 * EXPO_PUBLIC_YOUTUBE_API_KEY ships in the app bundle, so it must be a key
 * restricted to the YouTube Data API (and ideally to the app).
 */
const API_KEY = process.env.EXPO_PUBLIC_YOUTUBE_API_KEY;
const API = "https://www.googleapis.com/youtube/v3";
export const PAGE_SIZE = 50;

export type YoutubeVideo = {
  id: string;
  title: string;
  description: string;
  /** ISO time the video was published (falls back to when it was added). */
  publishedAt: string;
  thumbnail: string | null;
};

export type PlaylistPage = {
  videos: YoutubeVideo[];
  nextPageToken: string | null;
  /** YouTube's count for the whole playlist, private/deleted included. */
  totalResults: number;
};

export type YoutubeErrorKind = "offline" | "quota" | "key" | "notFound" | "other";

export class YoutubeApiError extends Error {
  constructor(
    readonly kind: YoutubeErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "YoutubeApiError";
  }
}

export function youtubeErrorKind(error: unknown): YoutubeErrorKind | null {
  if (!error) return null;
  return error instanceof YoutubeApiError ? error.kind : "other";
}

type Thumbs = Partial<Record<"default" | "medium" | "high" | "standard" | "maxres", { url: string }>>;

type PlaylistItem = {
  snippet?: {
    title?: string;
    description?: string;
    publishedAt?: string;
    thumbnails?: Thumbs;
    resourceId?: { videoId?: string };
  };
  contentDetails?: { videoId?: string; videoPublishedAt?: string };
  status?: { privacyStatus?: string };
};

const HIDDEN_TITLES = new Set(["Private video", "Deleted video"]);

function bestThumb(thumbs: Thumbs | undefined): string | null {
  return thumbs?.high?.url ?? thumbs?.medium?.url ?? thumbs?.standard?.url ?? thumbs?.default?.url ?? null;
}

async function callApi<T>(path: string, params: Record<string, string>): Promise<T> {
  if (!API_KEY) throw new YoutubeApiError("key", "EXPO_PUBLIC_YOUTUBE_API_KEY is not set in this build.");
  const query = new URLSearchParams({ ...params, key: API_KEY }).toString();
  let response: Response;
  try {
    response = await fetch(`${API}/${path}?${query}`);
  } catch (error) {
    throw new YoutubeApiError("offline", error instanceof Error ? error.message : "Network request failed");
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const reason: string = body?.error?.errors?.[0]?.reason ?? "";
    const message: string = body?.error?.message ?? `HTTP ${response.status}`;
    // Logged for debugging; the screen shows saved classes and a short note.
    console.warn(`[youtube] ${path} failed: ${response.status} ${reason} ${message}`);
    if (/quota|rateLimit/i.test(reason)) throw new YoutubeApiError("quota", message);
    if (/key|forbidden|accessNotConfigured/i.test(reason) || response.status === 400) {
      throw new YoutubeApiError("key", message);
    }
    if (response.status === 404) throw new YoutubeApiError("notFound", message);
    throw new YoutubeApiError("other", message);
  }
  return body as T;
}

/** One page (up to 50) of a playlist: public and unlisted videos, never private or deleted ones. */
export async function fetchPlaylistPage(playlistId: string, pageToken: string | null): Promise<PlaylistPage> {
  const body = await callApi<{ items?: PlaylistItem[]; nextPageToken?: string; pageInfo?: { totalResults?: number } }>(
    "playlistItems",
    {
      part: "snippet,contentDetails,status",
      maxResults: String(PAGE_SIZE),
      playlistId,
      ...(pageToken ? { pageToken } : {}),
    },
  );
  const videos: YoutubeVideo[] = [];
  for (const item of body.items ?? []) {
    const id = item.contentDetails?.videoId ?? item.snippet?.resourceId?.videoId;
    const title = item.snippet?.title ?? "";
    if (!id || HIDDEN_TITLES.has(title)) continue;
    // Public and unlisted videos both play for anyone with the link, and the
    // channel puts unlisted classes into its playlists on purpose (Bhakti
    // Sastri's only class is unlisted). Private ones can't play: skip them.
    const privacy = item.status?.privacyStatus;
    if (privacy && privacy !== "public" && privacy !== "unlisted") continue;
    videos.push({
      id,
      title,
      description: item.snippet?.description ?? "",
      publishedAt: item.contentDetails?.videoPublishedAt ?? item.snippet?.publishedAt ?? "",
      thumbnail: bestThumb(item.snippet?.thumbnails),
    });
  }
  return { videos, nextPageToken: body.nextPageToken ?? null, totalResults: body.pageInfo?.totalResults ?? videos.length };
}

/** One video's details, for a player opened without its playlist loaded. */
export async function fetchVideo(videoId: string): Promise<YoutubeVideo | null> {
  const body = await callApi<{
    items?: { id: string; snippet?: { title?: string; description?: string; publishedAt?: string; thumbnails?: Thumbs } }[];
  }>("videos", { part: "snippet", id: videoId });
  const item = body.items?.[0];
  if (!item) return null;
  return {
    id: item.id,
    title: item.snippet?.title ?? "",
    description: item.snippet?.description ?? "",
    publishedAt: item.snippet?.publishedAt ?? "",
    thumbnail: bestThumb(item.snippet?.thumbnails),
  };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-12T…" -> "12 Dec 2026". */
export function formatVideoDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function youtubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}
