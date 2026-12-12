import { useCallback, useMemo } from "react";
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Stack, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  classCategoryLabel,
  useClassSections,
  useDeleteClass,
  useSectionClasses,
  type SchoolClass,
  useCan,
} from "@space-kharagpur/api";
import { radii, spacing, videoColors, videoTypography } from "@space-kharagpur/ui";
import { confirmDestructive } from "../../../../../utils/confirm";
import { UNSORTED_SECTION_ID } from "../../../../../constants/classes";
import { VideoCard } from "../../../../../components/classes/VideoCard";
import { useVideoProgressMap } from "../../../../../utils/videoProgress";

/**
 * One section's videos — the leaf of the Video section's Category → Section
 * → Video browse.
 *
 * The list is paged 20 at a time (useSectionClasses) rather than fetched
 * whole: a section fed by a YouTube playlist grows every time the temple
 * uploads, and nothing here should get slower because of it. Thumbnails are
 * YouTube's own still images, so a screenful of cards costs a screenful of
 * small images and no video loading at all — playback starts only on the
 * detail screen, for the one video that was tapped.
 *
 * Reached with the sentinel id "unsorted" for synced videos that aren't in
 * any playlist-mapped section yet.
 */
export default function SectionVideosScreen() {
  const { sectionId: rawSectionId } = useLocalSearchParams<{ sectionId: string }>();
  const sectionId = rawSectionId === UNSORTED_SECTION_ID ? null : rawSectionId ?? null;
  const canManage = useCan().can("manage_classes");
  const { data: sections } = useClassSections();
  const deleteClass = useDeleteClass();

  const section = useMemo(
    () => (sectionId ? (sections ?? []).find((item) => item.id === sectionId) ?? null : null),
    [sections, sectionId],
  );

  const { data, isLoading, error, fetchNextPage, hasNextPage, isFetchingNextPage, refetch, isRefetching } =
    // Held off until the route parameter has actually arrived: null is the
    // unsorted bucket, a real query, so it can't double as "not known yet".
    useSectionClasses(sectionId, { enabled: Boolean(rawSectionId) });

  const videos = useMemo(() => (data?.pages ?? []).flatMap((page) => page.items), [data]);
  const videoIds = useMemo(() => videos.map((item) => item.id), [videos]);
  const { progress, refresh: refreshProgress } = useVideoProgressMap(videoIds);

  // Coming back from the player, every resume bar behind it is stale — it
  // wrote on its way out, and this list read before that happened.
  useFocusEffect(
    useCallback(() => {
      refreshProgress();
    }, [refreshProgress]),
  );

  const title = sectionId === null ? "Unsorted" : section?.name ?? "Section";
  const subtitle =
    sectionId === null
      ? "From the channel, not filed into a section yet"
      : section
        ? `${classCategoryLabel(section.category)}${
            section.youtube_playlist_id ? " · synced from a YouTube playlist" : ""
          }`
        : null;

  const handleDelete = async (item: SchoolClass) => {
    const confirmed = await confirmDestructive(
      "Delete this class?",
      item.source === "youtube"
        ? `"${item.title}" will be removed from the app for everyone, and won't come back on the next YouTube sync. The video stays on the channel.`
        : `"${item.title}" will be removed from the directory for everyone. This can't be undone.`,
    );
    if (!confirmed) return;
    deleteClass.mutate(item, {
      onError: (deleteError) => {
        Alert.alert("Couldn't delete", deleteError instanceof Error ? deleteError.message : "Please try again.");
      },
    });
  };

  const deletingId = typeof deleteClass.variables === "string" ? deleteClass.variables : deleteClass.variables?.id;

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <Stack.Screen options={{ title: title.toUpperCase() }} />
        <Text style={styles.note}>Loading videos…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Stack.Screen options={{ title: title.toUpperCase() }} />
        <Text style={[styles.note, styles.noteError]}>Couldn't load videos.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: title.toUpperCase() }} />
      <FlatList
        data={videos}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        // A RefreshControl rather than onRefresh/refreshing, so the spinner
        // picks up the section's own colours rather than the platform grey.
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor={videoColors.inkMute}
            colors={[videoColors.accent]}
            progressBackgroundColor={videoColors.surface}
          />
        }
        // Half a screen ahead, so the next page is usually already there by
        // the time the last card is reached.
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) fetchNextPage();
        }}
        ListHeaderComponent={
          subtitle ? (
            <View style={styles.header}>
              <Text style={styles.headerSubtitle}>{subtitle.toUpperCase()}</Text>
            </View>
          ) : null
        }
        ListEmptyComponent={
          <View style={styles.centered}>
            <Text style={styles.note}>No videos here yet.</Text>
          </View>
        }
        ListFooterComponent={
          isFetchingNextPage ? <Text style={styles.footerNote}>Loading more…</Text> : null
        }
        renderItem={({ item }) => (
          <VideoCard
            item={item}
            progress={progress.get(item.id) ?? null}
            onPress={() =>
              router.push({ pathname: "/classes/video/[classId]", params: { classId: item.id } })
            }
            actions={
              canManage ? (
                <>
                  <Pressable
                    style={({ pressed }) => [styles.actionButton, pressed && styles.actionPressed]}
                    onPress={() =>
                      router.push({ pathname: "/classes/video/create", params: { classId: item.id } })
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${item.title}`}
                  >
                    <Text style={styles.actionText}>EDIT</Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [styles.deleteButton, pressed && styles.deletePressed]}
                    onPress={() => handleDelete(item)}
                    disabled={deleteClass.isPending}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${item.title}`}
                  >
                    <Text style={styles.deleteText}>
                      {deleteClass.isPending && deletingId === item.id ? "DELETING…" : "DELETE"}
                    </Text>
                  </Pressable>
                </>
              ) : null
            }
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: videoColors.bg,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    backgroundColor: videoColors.bg,
  },
  note: {
    ...videoTypography.body,
    color: videoColors.inkMute,
  },
  noteError: {
    color: videoColors.danger,
  },
  listContent: {
    padding: spacing.lg,
    paddingBottom: spacing.huge,
  },
  header: {
    marginBottom: spacing.lg,
  },
  headerSubtitle: {
    ...videoTypography.eyebrow,
    color: videoColors.inkMute,
  },
  footerNote: {
    ...videoTypography.meta,
    color: videoColors.inkMute,
    textAlign: "center",
    paddingVertical: spacing.md,
  },
  actionButton: {
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: videoColors.hairline,
    backgroundColor: videoColors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    minHeight: 32,
    justifyContent: "center",
  },
  actionPressed: {
    backgroundColor: videoColors.surface2,
  },
  actionText: {
    ...videoTypography.label,
    color: videoColors.inkMute,
  },
  deleteButton: {
    borderRadius: radii.full,
    borderWidth: 1,
    // Tinted from videoColors.danger.
    borderColor: "rgba(181,52,31,0.3)",
    backgroundColor: "rgba(181,52,31,0.06)",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    minHeight: 32,
    justifyContent: "center",
  },
  deletePressed: {
    backgroundColor: "rgba(181,52,31,0.12)",
  },
  deleteText: {
    ...videoTypography.label,
    color: videoColors.danger,
  },
});
