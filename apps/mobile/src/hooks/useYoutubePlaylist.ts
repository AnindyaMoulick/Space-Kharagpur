import { useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { ClassPlaylist } from "../constants/youtubePlaylists";
import {
  fetchPlaylistPage,
  youtubeErrorKind,
  type PlaylistPage,
  type YoutubeErrorKind,
  type YoutubeVideo,
} from "../utils/youtubeApi";

export const youtubePlaylistKey = (playlistId: string) => ["youtube-playlist", playlistId] as const;

/** Never load more than this many pages (2,500 videos) of one playlist. */
const MAX_PAGES = 50;
/** How many videos the saved copy keeps per playlist. */
const SAVED_LIMIT = 300;
/** Re-ask YouTube at most this often on screen opens (pull-to-refresh always does). */
const STALE_MS = 5 * 60 * 1000;

type Saved = { videos: YoutubeVideo[]; totalResults: number; savedAt: number };
const storageKey = (playlistId: string) => `youtube-playlist:${playlistId}`;

function newestFirst(videos: YoutubeVideo[]): YoutubeVideo[] {
  return [...videos].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

/**
 * One playlist's videos, straight from YouTube, newest first.
 *
 * - Pages of 50 (nextPageToken). `loadMore` fetches the next page; when
 *   `loadAll` is set (or the playlist isn't already newest-first on
 *   YouTube) every page is fetched in the background, so sorting by date
 *   really puts the newest class first.
 * - The last loaded list is saved on the phone, so the screen opens at once
 *   and still works offline or when the API quota runs out; YouTube is
 *   asked again in the background.
 */
export function useYoutubePlaylist(playlist: ClassPlaylist | undefined, options: { loadAll?: boolean } = {}) {
  const playlistId = playlist?.id ?? "";
  const loadAll = Boolean(options.loadAll || (playlist && !playlist.newestFirst));

  const [saved, setSaved] = useState<Saved | null>(null);
  const [savedLoaded, setSavedLoaded] = useState(false);
  useEffect(() => {
    if (!playlistId) return;
    let cancelled = false;
    AsyncStorage.getItem(storageKey(playlistId))
      .then((raw) => {
        if (!cancelled && raw) setSaved(JSON.parse(raw) as Saved);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setSavedLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [playlistId]);

  const query = useInfiniteQuery({
    queryKey: youtubePlaylistKey(playlistId),
    queryFn: ({ pageParam }) => fetchPlaylistPage(playlistId, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last: PlaylistPage, all) => (all.length < MAX_PAGES ? last.nextPageToken : null),
    enabled: Boolean(playlistId),
    staleTime: STALE_MS,
    // Quota and key problems won't fix themselves on a retry.
    retry: (count, error) => !["quota", "key", "notFound"].includes(youtubeErrorKind(error) ?? "") && count < 2,
  });

  const { data, hasNextPage, isFetchingNextPage, fetchNextPage, error } = query;

  // Topic playlists: keep fetching until the whole list is in.
  useEffect(() => {
    if (loadAll && hasNextPage && !isFetchingNextPage && !error) fetchNextPage();
  }, [loadAll, hasNextPage, isFetchingNextPage, error, fetchNextPage]);

  const live = useMemo(() => {
    if (!data) return null;
    const seen = new Set<string>();
    const videos: YoutubeVideo[] = [];
    for (const page of data.pages) {
      for (const v of page.videos) {
        if (!seen.has(v.id)) {
          seen.add(v.id);
          videos.push(v);
        }
      }
    }
    return { videos: newestFirst(videos), totalResults: data.pages[0]?.totalResults ?? videos.length };
  }, [data]);

  // Save what we have once a load settles, for next time and for offline.
  const settled = Boolean(live) && !query.isFetching;
  useEffect(() => {
    if (!settled || !live || !playlistId) return;
    const copy: Saved = { videos: live.videos.slice(0, SAVED_LIMIT), totalResults: live.totalResults, savedAt: Date.now() };
    AsyncStorage.setItem(storageKey(playlistId), JSON.stringify(copy)).catch(() => {});
  }, [settled, live, playlistId]);

  const videos = live?.videos ?? (saved ? newestFirst(saved.videos) : []);
  const fullyLoaded = Boolean(live) && !hasNextPage;
  const errorKind: YoutubeErrorKind | null = youtubeErrorKind(error);

  return {
    videos,
    /** Videos in the playlist: exact once fully loaded, else YouTube's count. */
    count: fullyLoaded ? videos.length : (live?.totalResults ?? saved?.totalResults ?? videos.length),
    /** Nothing to show yet: first load with no saved copy. */
    isInitialLoading: videos.length === 0 && (query.isPending || !savedLoaded) && !error,
    /** The last load failed, so what's shown is the saved/earlier copy. */
    isShowingSaved: Boolean(error) && videos.length > 0,
    errorKind,
    hasMore: Boolean(hasNextPage),
    isLoadingMore: isFetchingNextPage,
    isRefreshing: query.isRefetching && !isFetchingNextPage,
    loadMore: () => {
      if (hasNextPage && !isFetchingNextPage) fetchNextPage();
    },
    refetch: query.refetch,
  };
}
