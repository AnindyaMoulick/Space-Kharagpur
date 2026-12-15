import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewToken,
} from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, spacing, typography } from "@space-kharagpur/ui";
import { ZoomableView } from "../../../components/homeContent/ZoomableView";
import { DrivePhoto } from "../../../components/darshan/DrivePhoto";
import { useDriveDarshan } from "../../../hooks/useDriveDarshan";
import { formatDarshanDate, type DarshanPhoto } from "../../../utils/driveDarshan";

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

/**
 * Today's Darshan: the latest day's photos from the "SPACE Darshan" Google
 * Drive folder as a full-screen gallery. Swipe left/right between photos,
 * pinch or double-tap to zoom, swipe down to close.
 */
export default function DarshanScreen() {
  const { day, isLoading, isShowingSaved, isRefreshing, refetch } = useDriveDarshan();
  const { width } = useWindowDimensions();
  const [pageHeight, setPageHeight] = useState(0);
  // Opened from a photo on the home screen: start on that photo.
  const { start } = useLocalSearchParams<{ start?: string }>();
  const startIndex = Math.max(0, Number(start) || 0);
  const [index, setIndex] = useState(startIndex);

  // Stable for the list's lifetime: FlatList refuses a changing handler.
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems[0];
    if (first?.index !== null && first?.index !== undefined) setIndex(first.index);
  }, []);

  const title = day ? `Darshan – ${formatDarshanDate(day.date)}` : "Darshan";
  const photos = day?.photos ?? [];
  const position = Math.min(index, Math.max(photos.length - 1, 0));

  return (
    <View style={styles.container} onLayout={(e) => setPageHeight(Math.round(e.nativeEvent.layout.height))}>
      <Stack.Screen options={{ title }} />

      {photos.length === 0 ? (
        <View style={styles.centered}>
          {isLoading ? (
            <>
              <ActivityIndicator color={colors.gold[500]} size="large" />
              <Text style={styles.message}>Loading Darshan…</Text>
            </>
          ) : (
            <>
              <Text style={styles.glyph}>🪔</Text>
              <Text style={styles.message}>Darshan photos will appear here</Text>
              <Pressable onPress={() => refetch()} style={styles.retry} accessibilityRole="button">
                <Text style={styles.retryText}>{isRefreshing ? "Checking…" : "Check again"}</Text>
              </Pressable>
            </>
          )}
        </View>
      ) : pageHeight === 0 ? null : (
        // Rendered only once the screen's height is known: Android sizes each
        // photo to its frame when it starts loading, so a photo started in a
        // not-yet-measured frame would be shrunk to nothing and show black.
        <FlatList<DarshanPhoto>
          data={photos}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => item.id}
          initialScrollIndex={Math.min(startIndex, photos.length - 1)}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          renderItem={({ item, index: i }) => (
            // Explicit height: a horizontal FlatList gives its rows no height
            // of their own, and the photo inside fills its parent.
            <View style={{ width, height: pageHeight }}>
              <ZoomableView onDismiss={leave}>
                <DrivePhoto
                  photo={item}
                  style={StyleSheet.absoluteFill}
                  contentFit="contain"
                  spinnerColor={colors.gold[500]}
                  label={`Darshan photo ${i + 1} of ${photos.length}`}
                />
              </ZoomableView>
            </View>
          )}
        />
      )}

      {photos.length > 0 || isShowingSaved ? (
        <SafeAreaView edges={["bottom"]} style={styles.footer} pointerEvents="none">
          {isShowingSaved ? (
            <Text style={styles.note}>No internet connection – showing saved Darshan</Text>
          ) : null}
          {photos.length > 1 ? <Text style={styles.counter}>{`${position + 1} / ${photos.length}`}</Text> : null}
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
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    padding: spacing.xl,
  },
  glyph: {
    fontSize: 40,
  },
  message: {
    ...typography.body,
    color: colors.neutral[0],
    textAlign: "center",
  },
  retry: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.gold[500],
  },
  retryText: {
    ...typography.bodyMedium,
    color: colors.gold[500],
  },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    gap: spacing.xs,
    paddingBottom: spacing.md,
  },
  note: {
    ...typography.caption,
    color: colors.neutral[0],
    backgroundColor: "rgba(0,0,0,0.6)",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 999,
    overflow: "hidden",
  },
  counter: {
    ...typography.caption,
    color: colors.neutral[0],
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: spacing.md,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: "hidden",
  },
});
