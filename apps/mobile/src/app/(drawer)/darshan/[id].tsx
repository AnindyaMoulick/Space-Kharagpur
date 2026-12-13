import { useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewToken,
} from "react-native";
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
import { useFullBleed } from "../../../components/safeArea";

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
  // Black photo viewer runs under the navigation bar; its own bottom bar
  // places itself with SafeAreaView edges={["bottom"]}.
  useFullBleed();
  const params = useLocalSearchParams<{
    id: string;
    context?: ViewerContext;
    date?: string;
    month?: string;
    slot?: DarshanSlot;
  }>();
  const { devotee } = useProfile();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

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

  // Where the tapped darshan sits in `list`. -1 until the query behind that
  // context resolves — on a cold start (deep link, or the archive list still
  // in flight) the first renders have an empty list, so this can't be
  // captured once into state or every viewer would open on the wrong photo.
  const targetIndex = list.findIndex((d) => d.id === params.id);
  const [scrolledIndex, setScrolledIndex] = useState<number | null>(null);
  const [controlsVisible, setControlsVisible] = useState(true);
  // Measured rather than assumed: the window height includes anything the
  // navigator puts around this screen, and a page taller than the viewport
  // pushes the image off-centre.
  const [pageHeight, setPageHeight] = useState(0);
  const listRef = useRef<FlatList<Darshan>>(null);

  // initialScrollIndex only applies at mount, and at mount the list is often
  // still empty — so jump once the target actually appears.
  const hasScrolledToTarget = useRef(false);
  useEffect(() => {
    if (hasScrolledToTarget.current || targetIndex < 0) return;
    hasScrolledToTarget.current = true;
    setScrolledIndex(targetIndex);
    if (targetIndex > 0) {
      // Next frame: the FlatList has to have laid the row out before it can
      // be scrolled to.
      requestAnimationFrame(() => listRef.current?.scrollToIndex({ index: targetIndex, animated: false }));
    }
  }, [targetIndex]);

  const { data: favoriteIds } = useFavoriteIds(devotee?.id);
  const toggleFavorite = useToggleFavorite(devotee?.id);

  // FlatList refuses a changing onViewableItemsChanged, so the handler is
  // captured once — which means it can only read live values through a ref,
  // not from the closure it was created in.
  const paging = useRef({ list, archiveQuery, context: params.context });
  paging.current = { list, archiveQuery, context: params.context };

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems[0];
    if (first?.index !== null && first?.index !== undefined) {
      setScrolledIndex(first.index);
      const { list: items, archiveQuery: query, context } = paging.current;
      if (context === "archive" && first.index >= items.length - 3) {
        if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage();
      }
    }
  }).current;

  const current = list[scrolledIndex ?? Math.max(targetIndex, 0)];

  if (list.length === 0 || !current) {
    return (
      <SafeAreaView style={styles.loading} edges={["top"]}>
        <Text style={styles.loadingText}>Loading Darshan…</Text>
      </SafeAreaView>
    );
  }

  const isFavorited = favoriteIds?.has(current.id) ?? false;

  return (
    <View style={styles.container} onLayout={(e) => setPageHeight(e.nativeEvent.layout.height)}>
      <FlatList
        ref={listRef}
        data={list}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => item.id}
        initialScrollIndex={Math.max(targetIndex, 0)}
        getItemLayout={(_, index) => ({ length: screenWidth, offset: screenWidth * index, index })}
        // The list can be shorter than initialScrollIndex for a beat while a
        // later archive page is still loading; without this the scroll throws
        // and the viewer comes up blank.
        onScrollToIndexFailed={({ index }) => {
          requestAnimationFrame(() => listRef.current?.scrollToIndex({ index, animated: false }));
        }}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        renderItem={({ item }) => (
          // Explicit height, not flex: 1 — a horizontal FlatList lays its rows
          // out along the x axis only, so a flex child collapses to zero
          // height and the absolutely-filled image inside renders nothing.
          <View style={{ width: screenWidth, height: pageHeight || screenHeight }}>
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
