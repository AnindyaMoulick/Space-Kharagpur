import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useClassSections, useProfile, useCan } from "@space-kharagpur/api";
import { radii, spacing, videoColors, videoTypography } from "@space-kharagpur/ui";
import { YOUTUBE_CHANNEL_ID } from "../../../../constants/classes";

/**
 * Every public playlist on the SPACE Kharagpur channel, read straight from
 * the YouTube Data API.
 *
 * This screen does not sync anything — that is the sync-youtube edge
 * function's job, and tapping "Sync now" on the Video tab is what runs it.
 * What this is for is answering "did the channel actually publish that
 * playlist yet?" without leaving the app: each row says whether the sync has
 * already turned that playlist into a section, so a playlist showing NOT
 * SYNCED means the next tap of Sync now will pick it up.
 *
 * ── On the API key ───────────────────────────────────────────────────
 * EXPO_PUBLIC_YOUTUBE_API_KEY is compiled into the app bundle and is
 * readable by anyone who downloads the app. That is acceptable *only*
 * because this key is restricted in the Google Cloud console to the YouTube
 * Data API and to read-only public data, which is the same data any
 * logged-out visitor to youtube.com can see. It must never be the same key
 * the edge function uses — that one lives in Supabase secrets and never
 * ships. If the key is unset the screen says so and stops; it does not
 * fall back to a hardcoded one.
 */

const YOUTUBE_PLAYLISTS_URL = "https://www.googleapis.com/youtube/v3/playlists";

/** The endpoint's own maximum, and the page size the sync uses too. */
const PAGE_SIZE = 50;

const API_KEY = process.env.EXPO_PUBLIC_YOUTUBE_API_KEY;

/** One row of the list — only the fields this screen renders. */
type ChannelPlaylist = {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string | null;
  itemCount: number;
};

type PlaylistsResponse = {
  nextPageToken?: string;
  items?: Array<{
    id?: string;
    snippet?: {
      title?: string;
      description?: string;
      thumbnails?: Record<string, { url?: string } | undefined>;
    };
    contentDetails?: { itemCount?: number };
  }>;
  error?: { message?: string };
};

/**
 * One page of playlists.list. `pageToken` is undefined for the first page;
 * every later call passes the previous response's nextPageToken back.
 *
 * A failed request is turned into an Error carrying Google's own message —
 * "The request cannot be completed because you have exceeded your quota"
 * tells whoever is looking exactly what to fix, where "Couldn't load" does
 * not.
 */
async function fetchPlaylistPage(
  pageToken?: string,
): Promise<{ items: ChannelPlaylist[]; nextPageToken?: string }> {
  if (!API_KEY) throw new Error("EXPO_PUBLIC_YOUTUBE_API_KEY is not set.");

  const params = new URLSearchParams({
    part: "snippet,contentDetails",
    channelId: YOUTUBE_CHANNEL_ID,
    maxResults: String(PAGE_SIZE),
    key: API_KEY,
  });
  if (pageToken) params.set("pageToken", pageToken);

  const response = await fetch(`${YOUTUBE_PLAYLISTS_URL}?${params}`);
  const body = (await response.json()) as PlaylistsResponse;

  if (!response.ok) {
    throw new Error(body.error?.message ?? `YouTube replied ${response.status}.`);
  }

  const items: ChannelPlaylist[] = [];
  for (const item of body.items ?? []) {
    const title = item.snippet?.title?.trim();
    if (!item.id || !title) continue;
    const thumbnails = item.snippet?.thumbnails ?? {};
    items.push({
      id: item.id,
      title,
      description: item.snippet?.description?.trim() ?? "",
      // medium (320x180) is the size the list renders; high and default are
      // fallbacks for a playlist whose cover video has no medium thumbnail.
      thumbnailUrl: thumbnails.medium?.url ?? thumbnails.high?.url ?? thumbnails.default?.url ?? null,
      itemCount: item.contentDetails?.itemCount ?? 0,
    });
  }

  return { items, nextPageToken: body.nextPageToken };
}

export default function ChannelPlaylistsScreen() {
  const { isLoading: isProfileLoadingRaw } = useProfile();
  const access = useCan();
  const canManage = access.can("manage_classes");
  const isProfileLoading = isProfileLoadingRaw || access.isLoading;
  const { data: sections } = useClassSections();

  const [playlists, setPlaylists] = useState<ChannelPlaylist[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Loads the first page, replacing whatever is on screen. Used by the
   * initial load, by pull-to-refresh, and by the retry button — all three
   * mean the same thing, so they share one function.
   */
  const loadFirstPage = useCallback(async (mode: "initial" | "refresh") => {
    if (mode === "refresh") setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);

    try {
      const page = await fetchPlaylistPage();
      setPlaylists(page.items);
      setNextPageToken(page.nextPageToken);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Couldn't load playlists.");
      // The previous list is cleared on purpose: a half-refreshed list that
      // silently keeps stale rows next to an error banner is harder to read
      // than an empty one that says what went wrong.
      setPlaylists([]);
      setNextPageToken(undefined);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  /**
   * The next page, appended. Guarded on both flags: FlatList fires
   * onEndReached more than once while a load is in flight, and without the
   * guard the same pageToken would be spent several times over.
   */
  const loadMore = useCallback(async () => {
    if (!nextPageToken || isLoadingMore || isLoading) return;
    setIsLoadingMore(true);
    try {
      const page = await fetchPlaylistPage(nextPageToken);
      // Keyed by id rather than concatenated blindly — a playlist created
      // while the pages were being walked shifts the window and can push
      // one into two pages at once, which would be a duplicate key crash.
      setPlaylists((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...page.items.filter((item) => !seen.has(item.id))];
      });
      setNextPageToken(page.nextPageToken);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Couldn't load more playlists.");
      // Cleared so onEndReached stops retrying a token that just failed.
      setNextPageToken(undefined);
    } finally {
      setIsLoadingMore(false);
    }
  }, [nextPageToken, isLoadingMore, isLoading]);

  useEffect(() => {
    if (!API_KEY) {
      setIsLoading(false);
      setError("EXPO_PUBLIC_YOUTUBE_API_KEY is not set in this build.");
      return;
    }
    void loadFirstPage("initial");
  }, [loadFirstPage]);

  // playlist id -> the section the sync made for it, so each row can say
  // whether it has landed in the app yet.
  const sectionByPlaylist = useMemo(() => {
    const byPlaylist = new Map<string, string>();
    for (const section of sections ?? []) {
      if (section.youtube_playlist_id) byPlaylist.set(section.youtube_playlist_id, section.name);
    }
    return byPlaylist;
  }, [sections]);

  const totalVideos = useMemo(
    () => playlists.reduce((sum, playlist) => sum + playlist.itemCount, 0),
    [playlists],
  );

  if (!isProfileLoading && !canManage) {
    return (
      <View style={styles.centered}>
        <Text style={styles.note}>You don’t have permission to browse the channel's playlists.</Text>
      </View>
    );
  }

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={videoColors.accent} />
        <Text style={styles.note}>Asking YouTube…</Text>
      </View>
    );
  }

  if (error && playlists.length === 0) {
    return (
      <View style={styles.centered}>
        <Text style={[styles.note, styles.noteError]}>{error}</Text>
        {API_KEY ? (
          <Pressable
            onPress={() => void loadFirstPage("initial")}
            style={styles.retry}
            accessibilityRole="button"
          >
            <Text style={styles.retryText}>TRY AGAIN</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={styles.content}
      data={playlists}
      keyExtractor={(item) => item.id}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => void loadFirstPage("refresh")}
          tintColor={videoColors.inkMute}
        />
      }
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={styles.headerCount}>
            {playlists.length} PLAYLIST{playlists.length === 1 ? "" : "S"} / {totalVideos} VIDEOS
          </Text>
          <Text style={styles.headerNote}>
            Read straight from YouTube. Tap SYNC NOW on the Video tab to pull these into the app.
          </Text>
          {/* A page that failed mid-scroll leaves the rows already loaded
              in place, so this sits above them rather than replacing them. */}
          {error ? <Text style={[styles.headerNote, styles.noteError]}>{error}</Text> : null}
        </View>
      }
      renderItem={({ item }) => (
        <PlaylistRow playlist={item} sectionName={sectionByPlaylist.get(item.id) ?? null} />
      )}
      ListEmptyComponent={
        <View style={styles.centered}>
          <Text style={styles.note}>This channel has no public playlists.</Text>
        </View>
      }
      ListFooterComponent={
        isLoadingMore ? (
          <View style={styles.footer}>
            <ActivityIndicator color={videoColors.accent} />
          </View>
        ) : null
      }
      onEndReached={() => void loadMore()}
      // Half a screen from the bottom: far enough that the next page is
      // usually there by the time the scroll reaches it.
      onEndReachedThreshold={0.5}
    />
  );
}

function PlaylistRow({
  playlist,
  sectionName,
}: {
  playlist: ChannelPlaylist;
  sectionName: string | null;
}) {
  return (
    <View style={styles.row}>
      {playlist.thumbnailUrl ? (
        <Image source={{ uri: playlist.thumbnailUrl }} style={styles.thumbnail} />
      ) : (
        <View style={StyleSheet.flatten([styles.thumbnail, styles.thumbnailEmpty])}>
          <Text style={styles.thumbnailIcon}>▶</Text>
        </View>
      )}
      <View style={styles.rowBody}>
        <Text style={styles.rowTitle} numberOfLines={2}>
          {playlist.title}
        </Text>
        <Text style={styles.rowMeta}>
          {playlist.itemCount} VIDEO{playlist.itemCount === 1 ? "" : "S"}
          <Text style={styles.rowSeparator}> / </Text>
          {sectionName ? `SYNCED AS "${sectionName.toUpperCase()}"` : "NOT SYNCED YET"}
        </Text>
        {/* The id is what the sync keys on, so it is worth being able to
            read off the screen when a mapping looks wrong. */}
        <Text style={styles.rowId} selectable numberOfLines={1}>
          {playlist.id}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
    backgroundColor: videoColors.bg,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.huge,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    padding: spacing.xl,
    backgroundColor: videoColors.bg,
  },
  note: {
    ...videoTypography.body,
    color: videoColors.inkMute,
    textAlign: "center",
  },
  noteError: {
    color: videoColors.danger,
  },
  retry: {
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: videoColors.hairline,
    backgroundColor: videoColors.surface,
    paddingHorizontal: spacing.md,
    minHeight: 40,
    justifyContent: "center",
  },
  retryText: {
    ...videoTypography.label,
    color: videoColors.inkMute,
  },
  header: {
    gap: spacing.xs,
    marginBottom: spacing.lg,
  },
  headerCount: {
    ...videoTypography.display,
    color: videoColors.ink,
  },
  headerNote: {
    ...videoTypography.meta,
    color: videoColors.inkMute,
  },
  row: {
    flexDirection: "row",
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: videoColors.hairline,
  },
  thumbnail: {
    width: 112,
    height: 63,
    borderRadius: 6,
    backgroundColor: videoColors.surface2,
  },
  thumbnailEmpty: {
    alignItems: "center",
    justifyContent: "center",
  },
  thumbnailIcon: {
    ...videoTypography.body,
    color: videoColors.inkFaint,
  },
  rowBody: {
    flex: 1,
    gap: 4,
  },
  rowTitle: {
    ...videoTypography.title,
    color: videoColors.ink,
  },
  rowMeta: {
    ...videoTypography.meta,
    color: videoColors.inkMute,
  },
  rowSeparator: {
    color: videoColors.inkFaint,
  },
  rowId: {
    ...videoTypography.meta,
    color: videoColors.inkFaint,
  },
  footer: {
    paddingVertical: spacing.lg,
    alignItems: "center",
  },
});
