import { useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { radii, spacing, typography } from "@space-kharagpur/ui";
import { useTheme, useThemedStyles } from "../../../../theme/ThemeProvider";
import type { AppTheme } from "../../../../theme/themes";
import { findClassPlaylist } from "../../../../constants/youtubePlaylists";
import { useYoutubePlaylist } from "../../../../hooks/useYoutubePlaylist";
import { Shimmer, StatusNote, VideoRow } from "../../../../components/classes/youtube/parts";
import { openVideo } from "../../../../components/classes/youtube/PlaylistsHome";

/**
 * One playlist, newest first, 50 at a time: scrolling to the bottom loads
 * the next page until the whole playlist is in. The search box filters the
 * videos loaded so far by title.
 */
export default function PlaylistScreen() {
  const { playlistId } = useLocalSearchParams<{ playlistId: string }>();
  const playlist = findClassPlaylist(playlistId);
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  const [search, setSearch] = useState("");
  const { videos, count, isInitialLoading, errorKind, isShowingSaved, hasMore, isLoadingMore, isRefreshing, loadMore, refetch } =
    useYoutubePlaylist(playlist);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? videos.filter((v) => v.title.toLowerCase().includes(q)) : videos;
  }, [videos, search]);

  if (!playlist) {
    return (
      <View style={styles.centered}>
        <Text style={styles.empty}>This playlist is no longer in the app.</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: playlist.title }} />
      <FlatList
        data={shown}
        keyExtractor={(v) => v.id}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={6}
        windowSize={7}
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (!search.trim()) loadMore();
        }}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={() => refetch()} colors={[theme.accent]} tintColor={theme.accent} />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.searchBox}>
              <Text style={styles.searchIcon}>🔍</Text>
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search classes"
                placeholderTextColor={theme.textSecondary}
                style={styles.searchInput}
                returnKeyType="search"
                autoCorrect={false}
                clearButtonMode="while-editing"
                accessibilityLabel="Search classes by title"
              />
            </View>
            {!isInitialLoading ? (
              <Text style={styles.count}>
                {search.trim() ? `${shown.length} of ${videos.length} loaded` : `${count} ${count === 1 ? "video" : "videos"}`}
              </Text>
            ) : null}
            {isShowingSaved ? <StatusNote kind={errorKind} /> : null}
          </View>
        }
        renderItem={({ item }) => <VideoRow video={item} onPress={() => openVideo(item.id, playlist.id)} />}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
        ListEmptyComponent={
          isInitialLoading ? (
            <View style={{ gap: spacing.md }}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={{ gap: spacing.xs }}>
                  <Shimmer style={{ aspectRatio: 16 / 9, borderRadius: radii.lg }} />
                  <Shimmer style={{ height: 14, width: "70%" }} />
                </View>
              ))}
            </View>
          ) : errorKind ? (
            <Pressable onPress={() => refetch()} style={styles.retry} accessibilityRole="button">
              <Text style={styles.retryText}>Couldn&apos;t load classes. Tap to retry</Text>
            </Pressable>
          ) : (
            <Text style={styles.empty}>{search.trim() ? "No loaded class matches that search." : "No classes here yet."}</Text>
          )
        }
        ListFooterComponent={
          isLoadingMore || (hasMore && !errorKind && shown.length > 0) ? (
            <ActivityIndicator color={theme.accent} style={{ marginVertical: spacing.lg }} />
          ) : null
        }
      />
    </View>
  );
}

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.background },
    centered: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: t.background, padding: spacing.lg },
    content: { padding: spacing.md, paddingBottom: spacing.xxl },
    header: { gap: spacing.sm, marginBottom: spacing.md },
    searchBox: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      backgroundColor: t.surface,
      borderRadius: radii.full,
      borderWidth: 1,
      borderColor: t.divider,
      paddingHorizontal: spacing.md,
    },
    searchIcon: { fontSize: 14 },
    searchInput: { flex: 1, ...typography.body, color: t.text, paddingVertical: spacing.sm },
    count: { ...typography.caption, color: t.textSecondary },
    retry: { paddingVertical: spacing.lg, borderRadius: radii.md, backgroundColor: t.surfaceMuted, alignItems: "center" },
    retryText: { ...typography.bodyMedium, color: t.danger },
    empty: { ...typography.body, color: t.textSecondary, textAlign: "center", marginTop: spacing.lg },
  });
