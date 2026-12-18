import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { useTheme, useThemedStyles } from "../../../theme/ThemeProvider";
import type { AppTheme } from "../../../theme/themes";
import { CLASS_PLAYLISTS, type ClassPlaylist } from "../../../constants/youtubePlaylists";
import { useYoutubePlaylist } from "../../../hooks/useYoutubePlaylist";
import type { YoutubeErrorKind } from "../../../utils/youtubeApi";
import { Shimmer, StatusNote, Thumb, VideoTile } from "./parts";

const PREVIEW_COUNT = 10;

export function openVideo(videoId: string, playlistId: string) {
  router.push({ pathname: "/classes/watch/[videoId]", params: { videoId, playlistId } });
}

/**
 * Classes home: one card per playlist in CLASS_PLAYLISTS, each with its
 * latest 10 videos in a horizontal row and "See all". Loads straight from
 * YouTube, so new uploads appear without an app update.
 */
export function PlaylistsHome() {
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  // Each row reports its last error, for one shared note at the top.
  const [errors, setErrors] = useState<Record<string, YoutubeErrorKind | null>>({});
  const reportError = useCallback((id: string, kind: YoutubeErrorKind | null) => {
    setErrors((cur) => (cur[id] === kind ? cur : { ...cur, [id]: kind }));
  }, []);

  // Drawer routes stay mounted while you browse elsewhere, so the YouTube
  // query would otherwise keep showing the old upload list when Classes is
  // reopened. Invalidate only the channel uploads playlist on focus; the
  // active query refreshes in the background while its cached videos remain
  // visible. Topic playlists can be large and don't need this check.
  useFocusEffect(
    useCallback(() => {
      void queryClient.invalidateQueries({
        queryKey: ["youtube-playlist", CLASS_PLAYLISTS[0].id],
        exact: true,
      });
    }, [queryClient]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await queryClient.refetchQueries({ queryKey: ["youtube-playlist"] });
    } finally {
      setRefreshing(false);
    }
  };

  const kinds = Object.values(errors).filter(Boolean) as YoutubeErrorKind[];
  const note: YoutubeErrorKind | null = kinds.includes("offline") ? "offline" : (kinds[0] ?? null);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[theme.accent]} tintColor={theme.accent} />
      }
    >
      <StatusNote kind={note} />
      {CLASS_PLAYLISTS.map((playlist) => (
        <PlaylistCard key={playlist.id} playlist={playlist} onError={reportError} />
      ))}
      <Text style={styles.footer}>Hare Krishna 🙏</Text>
    </ScrollView>
  );
}

function PlaylistCard({
  playlist,
  onError,
}: {
  playlist: ClassPlaylist;
  onError: (id: string, kind: YoutubeErrorKind | null) => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const { width } = useWindowDimensions();
  const tileWidth = Math.min(220, Math.round(width * 0.58));
  const { videos, count, isInitialLoading, errorKind, isShowingSaved, refetch } = useYoutubePlaylist(playlist);
  const preview = videos.slice(0, PREVIEW_COUNT);
  const failedEmpty = Boolean(errorKind) && videos.length === 0;

  // Only "showing saved" errors go to the shared note; an empty failed row
  // says so itself.
  const shared = isShowingSaved ? errorKind : null;
  useEffect(() => {
    onError(playlist.id, shared);
  }, [onError, playlist.id, shared]);

  const seeAll = () => router.push({ pathname: "/classes/playlist/[playlistId]", params: { playlistId: playlist.id } });

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        {preview[0] ? <Thumb uri={preview[0].thumbnail} style={styles.headerThumb} /> : null}
        <View style={styles.headerText}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {playlist.title}
          </Text>
          {!isInitialLoading && !failedEmpty ? (
            <Text style={styles.count}>
              {count} {count === 1 ? "video" : "videos"}
            </Text>
          ) : null}
        </View>
        {videos.length > 0 ? (
          <Pressable onPress={seeAll} hitSlop={8} accessibilityRole="button" accessibilityLabel={`See all ${playlist.title}`}>
            <Text style={styles.seeAll}>See all ›</Text>
          </Pressable>
        ) : null}
      </View>

      {isInitialLoading ? (
        <View style={styles.previewRow}>
          {[0, 1].map((i) => (
            <View key={i} style={{ width: tileWidth, gap: spacing.xs }}>
              <Shimmer style={{ aspectRatio: 16 / 9 }} />
              <Shimmer style={{ height: 12, width: "80%" }} />
            </View>
          ))}
        </View>
      ) : failedEmpty ? (
        <Pressable onPress={() => refetch()} style={styles.retry} accessibilityRole="button">
          <Text style={styles.retryText}>Couldn&apos;t load classes. Tap to retry</Text>
        </Pressable>
      ) : preview.length === 0 ? (
        <Text style={styles.empty}>No classes here yet.</Text>
      ) : (
        <FlatList
          horizontal
          data={preview}
          keyExtractor={(v) => v.id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.previewRow}
          initialNumToRender={3}
          windowSize={3}
          renderItem={({ item }) => <VideoTile video={item} width={tileWidth} onPress={() => openVideo(item.id, playlist.id)} />}
        />
      )}
    </View>
  );
}

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.background },
    content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl },
    card: {
      backgroundColor: t.surface,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: t.divider,
      paddingVertical: spacing.md,
      gap: spacing.sm,
      ...shadows.card,
    },
    cardHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md },
    headerThumb: { width: 56 },
    headerText: { flex: 1 },
    cardTitle: { ...typography.h3, color: t.text },
    count: { ...typography.caption, color: t.textSecondary },
    seeAll: { ...typography.label, color: t.accent },
    previewRow: { gap: spacing.sm, paddingHorizontal: spacing.md, flexDirection: "row" },
    retry: {
      marginHorizontal: spacing.md,
      paddingVertical: spacing.lg,
      borderRadius: radii.md,
      backgroundColor: t.surfaceMuted,
      alignItems: "center",
    },
    retryText: { ...typography.bodyMedium, color: t.danger },
    empty: { ...typography.body, color: t.textSecondary, paddingHorizontal: spacing.md },
    footer: { ...typography.caption, color: t.textSecondary, textAlign: "center", marginTop: spacing.sm },
  });
