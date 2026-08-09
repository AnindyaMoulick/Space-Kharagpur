import { useMemo, useRef, useState } from "react";
import { Dimensions, FlatList, Pressable, StyleSheet, Text, View, type ViewToken } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  useDarshanArchive,
  useDarshanById,
  useFavoriteDarshans,
  useFavoriteIds,
  useProfile,
  useTodayDarshans,
  useToggleFavorite,
  type Darshan,
  type DarshanSlot,
} from "@space-kharagpur/api";
import { colors, spacing, typography } from "@space-kharagpur/ui";
import { formatSlotLabel, sortBySlot } from "../../../constants/darshan";
import { ZoomableImage } from "../../../components/darshan/ZoomableImage";
import { DarshanActionBar } from "../../../components/darshan/DarshanActionBar";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

type ViewerContext = "today" | "archive" | "favorites" | undefined;

/**
 * Full-screen Darshan viewer. Swipe left/right moves between darshans in
 * whichever set the caller opened this from (`context` + its filters, see
 * the openViewer() calls in index/archive/favorites) — re-derived here
 * from the same TanStack Query hooks those screens used (cache hit, no
 * extra round trip) rather than serializing the whole id list through the
 * URL. Opened with no context (e.g. a push-notification deep link) just
 * shows the one darshan, no swiping.
 */
export default function DarshanViewerScreen() {
  const params = useLocalSearchParams<{
    id: string;
    context?: ViewerContext;
    date?: string;
    month?: string;
    slot?: DarshanSlot;
  }>();
  const { devotee } = useProfile();

  const { data: single } = useDarshanById(params.id);
  const todayQuery = useTodayDarshans();
  const archiveFilters = useMemo(
    () => ({ date: params.date, month: params.month, slot: params.slot }),
    [params.date, params.month, params.slot],
  );
  const archiveQuery = useDarshanArchive(archiveFilters);
  const favoritesQuery = useFavoriteDarshans(devotee?.id);

  const list: Darshan[] = useMemo(() => {
    if (params.context === "today") return sortBySlot(todayQuery.data ?? []);
    if (params.context === "archive") return archiveQuery.data?.pages.flatMap((p) => p.items) ?? [];
    if (params.context === "favorites") return favoritesQuery.data ?? [];
    return single ? [single] : [];
  }, [params.context, todayQuery.data, archiveQuery.data, favoritesQuery.data, single]);

  const initialIndex = Math.max(
    0,
    list.findIndex((d) => d.id === params.id),
  );
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [controlsVisible, setControlsVisible] = useState(true);
  const listRef = useRef<FlatList<Darshan>>(null);

  const { data: favoriteIds } = useFavoriteIds(devotee?.id);
  const toggleFavorite = useToggleFavorite(devotee?.id);

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems[0];
    if (first?.index !== null && first?.index !== undefined) {
      setCurrentIndex(first.index);
      if (params.context === "archive" && first.index >= list.length - 3) {
        if (archiveQuery.hasNextPage && !archiveQuery.isFetchingNextPage) archiveQuery.fetchNextPage();
      }
    }
  }).current;

  const current = list[currentIndex];

  if (list.length === 0 || !current) {
    return (
      <SafeAreaView style={styles.loading} edges={["top"]}>
        <Text style={styles.loadingText}>Loading Darshan…</Text>
      </SafeAreaView>
    );
  }

  const isFavorited = favoriteIds?.has(current.id) ?? false;

  return (
    <View style={styles.container}>
      <FlatList
        ref={listRef}
        data={list}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => item.id}
        initialScrollIndex={initialIndex}
        getItemLayout={(_, index) => ({ length: SCREEN_WIDTH, offset: SCREEN_WIDTH * index, index })}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        renderItem={({ item }) => (
          <View style={{ width: SCREEN_WIDTH, flex: 1 }}>
            <ZoomableImage
              darshan={item}
              onDismiss={() => router.back()}
              onSingleTap={() => setControlsVisible((v) => !v)}
            />
          </View>
        )}
      />

      {controlsVisible ? (
        <SafeAreaView style={styles.topOverlay} edges={["top"]} pointerEvents="box-none">
          <Pressable onPress={() => router.back()} style={styles.closeButton} accessibilityLabel="Close">
            <Text style={styles.closeButtonText}>✕</Text>
          </Pressable>
          <View style={styles.captionBox}>
            <Text style={styles.slotText}>{formatSlotLabel(current.slot)}</Text>
            <Text style={styles.dateText}>{current.darshan_date}</Text>
            {current.caption ? <Text style={styles.captionText}>{current.caption}</Text> : null}
          </View>
        </SafeAreaView>
      ) : null}

      {controlsVisible ? (
        <SafeAreaView edges={["bottom"]} style={styles.bottomOverlay}>
          <DarshanActionBar
            darshan={current}
            isFavorited={isFavorited}
            isFavoritePending={toggleFavorite.isPending}
            onToggleFavorite={() => toggleFavorite.mutate({ darshan: current, isFavorited })}
          />
        </SafeAreaView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
  },
  loading: {
    flex: 1,
    backgroundColor: "#000",
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    ...typography.body,
    color: colors.neutral[0],
  },
  topOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(26, 26, 26, 0.85)",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  closeButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  closeButtonText: {
    fontSize: 20,
    color: colors.neutral[0],
  },
  captionBox: {
    gap: 2,
  },
  slotText: {
    ...typography.bodyMedium,
    color: colors.gold[500],
  },
  dateText: {
    ...typography.caption,
    color: colors.neutral[300],
  },
  captionText: {
    ...typography.body,
    color: colors.neutral[0],
    marginTop: spacing.xs,
  },
  bottomOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
  },
});
