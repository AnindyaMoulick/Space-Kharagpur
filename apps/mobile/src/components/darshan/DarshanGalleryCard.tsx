import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewToken,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fontFamily, radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { ZoomableView } from "../homeContent/ZoomableView";
import { DrivePhoto } from "./DrivePhoto";
import { HeartIcon } from "./DarshanIcons";
import type { DarshanPhoto } from "../../utils/driveDarshan";

export type GalleryPhotoItem = {
  /** Google Drive file ID. */
  id: string;
  photo: DarshanPhoto;
  title?: string | null;
  caption?: string | null;
  likesCount: number;
  liked: boolean;
};

/**
 * Main rounded Deity Darshan photo card with horizontal swiping across all
 * Google Drive photos for a date or festival album, a semi-transparent
 * heart/like pill overlay in the bottom-left corner, pagination dots, and a
 * full-screen zoomable lightbox on tap.
 */
export function DarshanGalleryCard({
  items,
  isLoading,
  emptyTitle = "No darshan uploaded for this date",
  emptySubtitle = "Try selecting another date or browse the Featured Albums below.",
  onToggleLike,
  onAdminAction,
  adminActionLabel = "+ Link Drive Folder",
  initialIndex = 0,
}: {
  items: GalleryPhotoItem[];
  isLoading: boolean;
  emptyTitle?: string;
  emptySubtitle?: string;
  onToggleLike: (item: GalleryPhotoItem) => void;
  onAdminAction?: () => void;
  adminActionLabel?: string;
  initialIndex?: number;
}) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const cardWidth = Math.min(screenWidth - spacing.lg * 2, 540);
  const cardHeight = Math.round(cardWidth * 0.92);

  const listRef = useRef<FlatList<GalleryPhotoItem>>(null);
  const clampedInitial = Math.min(Math.max(0, initialIndex), Math.max(0, items.length - 1));
  const [activeIndex, setActiveIndex] = useState(clampedInitial);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Reset carousel to the start whenever the photo set or requested initialIndex changes.
  const resetKey = `${items[0]?.id ?? ""}:${items.length}:${clampedInitial}`;
  const [seenResetKey, setSeenResetKey] = useState(resetKey);
  if (resetKey !== seenResetKey) {
    setSeenResetKey(resetKey);
    setActiveIndex(clampedInitial);
  }

  useEffect(() => {
    if (items.length > 0 && listRef.current) {
      try {
        listRef.current.scrollToOffset({ offset: clampedInitial * cardWidth, animated: false });
      } catch {
        // Ignore before initial layout.
      }
    }
  }, [resetKey, items.length, clampedInitial, cardWidth]);

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (cardWidth <= 0) return;
    const next = Math.min(items.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / cardWidth)));
    if (next !== activeIndex) setActiveIndex(next);
  };

  const onLightboxViewableChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems[0];
    if (first?.index !== null && first?.index !== undefined) {
      setLightboxIndex(first.index);
    }
  }, []);

  if (isLoading && items.length === 0) {
    return (
      <View style={styles.wrapper}>
        <View style={[styles.card, styles.emptyCard, { width: cardWidth, height: cardHeight }]}>
          <ActivityIndicator color={colors.accent} size="large" />
          <Text style={styles.loadingText}>Loading darshan…</Text>
        </View>
      </View>
    );
  }

  if (items.length === 0) {
    return (
      <View style={styles.wrapper}>
        <View style={[styles.card, styles.emptyCard, { width: cardWidth, height: cardHeight }]}>
          <View style={styles.emptyGlyphBadge}>
            <Text style={styles.emptyGlyph}>🪔</Text>
          </View>
          <Text style={styles.emptyTitle}>{emptyTitle}</Text>
          <Text style={styles.emptySubtitle}>{emptySubtitle}</Text>
          {onAdminAction ? (
            <Pressable
              onPress={onAdminAction}
              accessibilityRole="button"
              style={({ pressed }) => [styles.uploadCta, pressed && styles.pressed]}
            >
              <Text style={styles.uploadCtaText}>{adminActionLabel}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }

  const currentItem = items[Math.min(activeIndex, items.length - 1)] ?? items[0];
  const lightboxItem = lightboxIndex !== null ? items[Math.min(lightboxIndex, items.length - 1)] : null;

  return (
    <View style={styles.wrapper}>
      <View style={[styles.card, { width: cardWidth, height: cardHeight }]}>
        <FlatList<GalleryPhotoItem>
          ref={listRef}
          data={items}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => item.id}
          getItemLayout={(_, i) => ({ length: cardWidth, offset: cardWidth * i, index: i })}
          onScroll={onScroll}
          scrollEventThrottle={16}
          renderItem={({ item, index }) => (
            <Pressable
              onPress={() => setLightboxIndex(index)}
              accessibilityRole="imagebutton"
              accessibilityLabel={`Darshan photo ${index + 1} of ${items.length}. Tap to view full screen.`}
              style={{ width: cardWidth, height: cardHeight }}
            >
              <DrivePhoto
                photo={item.photo}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                spinnerColor={colors.accent}
                label={item.title ?? `Darshan photo ${index + 1}`}
              />
            </Pressable>
          )}
        />

        {/* Semi-transparent heart/like pill overlay in the bottom-left corner */}
        <Pressable
          onPress={() => onToggleLike(currentItem)}
          accessibilityRole="button"
          accessibilityLabel={
            currentItem.liked
              ? `Unlike darshan photo, ${currentItem.likesCount} likes`
              : `Like darshan photo, ${currentItem.likesCount} likes`
          }
          accessibilityState={{ selected: currentItem.liked }}
          style={({ pressed }) => [styles.likePill, pressed && styles.likePillPressed]}
        >
          <HeartIcon
            color={currentItem.liked ? "#FF5263" : "#FFFFFF"}
            filled={currentItem.liked}
            size={17}
          />
          <Text style={styles.likeCount}>{currentItem.likesCount}</Text>
        </Pressable>

        {/* Subtle photo counter in bottom-right when multiple photos exist */}
        {items.length > 1 ? (
          <View style={styles.counterPill} pointerEvents="none">
            <Text style={styles.counterText}>
              {activeIndex + 1} / {items.length}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Optional caption under the card */}
      {currentItem.title || currentItem.caption ? (
        <View style={[styles.captionBox, { width: cardWidth }]}>
          {currentItem.title ? <Text style={styles.captionTitle}>{currentItem.title}</Text> : null}
          {currentItem.caption ? (
            <Text style={styles.captionText} numberOfLines={2}>
              {currentItem.caption}
            </Text>
          ) : null}
        </View>
      ) : null}

      {/* Horizontal swipe pagination dots */}
      {items.length > 1 ? (
        <View style={styles.dots}>
          {items.map((item, i) => (
            <View key={item.id} style={[styles.dot, i === activeIndex && styles.dotActive]} />
          ))}
        </View>
      ) : null}

      {/* Full-screen zoomable lightbox modal */}
      <Modal
        visible={lightboxIndex !== null}
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setLightboxIndex(null)}
      >
        <View style={styles.lightbox}>
          <StatusBar style="light" />
          {lightboxIndex !== null ? (
            <FlatList<GalleryPhotoItem>
              data={items}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              keyExtractor={(item) => `lb-${item.id}`}
              initialScrollIndex={Math.min(lightboxIndex, items.length - 1)}
              getItemLayout={(_, i) => ({ length: screenWidth, offset: screenWidth * i, index: i })}
              onViewableItemsChanged={onLightboxViewableChanged}
              viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
              renderItem={({ item, index }) => (
                <View style={{ width: screenWidth, height: screenHeight }}>
                  <ZoomableView onDismiss={() => setLightboxIndex(null)}>
                    <DrivePhoto
                      photo={item.photo}
                      style={StyleSheet.absoluteFill}
                      contentFit="contain"
                      spinnerColor={colors.gold[400]}
                      label={`Darshan photo ${index + 1} of ${items.length}`}
                    />
                  </ZoomableView>
                </View>
              )}
            />
          ) : null}

          <View style={[styles.lightboxTop, { paddingTop: insets.top + spacing.sm }]} pointerEvents="box-none">
            <View style={{ flex: 1 }}>
              {lightboxItem?.title ? (
                <Text style={styles.lightboxTitle} numberOfLines={1}>
                  {lightboxItem.title}
                </Text>
              ) : null}
              {items.length > 1 && lightboxIndex !== null ? (
                <Text style={styles.lightboxCounter}>
                  {lightboxIndex + 1} / {items.length}
                </Text>
              ) : null}
            </View>
            <Pressable
              onPress={() => setLightboxIndex(null)}
              accessibilityRole="button"
              accessibilityLabel="Close full screen viewer"
              style={({ pressed }) => [styles.lightboxClose, pressed && styles.pressed]}
            >
              <Text style={styles.lightboxCloseText}>✕</Text>
            </Pressable>
          </View>

          {lightboxItem ? (
            <View style={[styles.lightboxBottom, { paddingBottom: insets.bottom + spacing.lg }]} pointerEvents="box-none">
              <Pressable
                onPress={() => onToggleLike(lightboxItem)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.lightboxLikePill, pressed && styles.likePillPressed]}
              >
                <HeartIcon
                  color={lightboxItem.liked ? "#FF5263" : "#FFFFFF"}
                  filled={lightboxItem.liked}
                  size={18}
                />
                <Text style={styles.likeCount}>{lightboxItem.likesCount}</Text>
              </Pressable>
              {lightboxItem.caption ? (
                <Text style={styles.lightboxCaption} numberOfLines={3}>
                  {lightboxItem.caption}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: "center",
    paddingHorizontal: spacing.lg,
  },
  card: {
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    ...shadows.card,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
  },
  emptyGlyphBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  emptyGlyph: {
    fontSize: 30,
  },
  emptyTitle: {
    ...typography.cardTitle,
    color: colors.textPrimary,
    textAlign: "center",
  },
  emptySubtitle: {
    ...typography.caption,
    color: colors.textBody,
    textAlign: "center",
    maxWidth: 260,
  },
  loadingText: {
    ...typography.body,
    color: colors.textBody,
    marginTop: spacing.xs,
  },
  uploadCta: {
    marginTop: spacing.sm,
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.full,
  },
  uploadCtaText: {
    ...typography.label,
    fontSize: 13,
    color: "#FFFFFF",
  },
  likePill: {
    position: "absolute",
    left: spacing.md,
    bottom: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(22, 14, 10, 0.56)",
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.22)",
  },
  likePillPressed: {
    transform: [{ scale: 0.95 }],
    opacity: 0.9,
  },
  likeCount: {
    fontFamily: fontFamily.semiBold,
    fontSize: 13,
    lineHeight: 17,
    color: "#FFFFFF",
  },
  counterPill: {
    position: "absolute",
    right: spacing.md,
    bottom: spacing.md,
    backgroundColor: "rgba(22, 14, 10, 0.52)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  counterText: {
    fontFamily: fontFamily.medium,
    fontSize: 12,
    lineHeight: 16,
    color: "#FFFFFF",
  },
  captionBox: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  captionTitle: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
    textAlign: "center",
  },
  captionText: {
    ...typography.caption,
    color: colors.textBody,
    textAlign: "center",
  },
  dots: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: spacing.sm + 2,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.neutral[300],
  },
  dotActive: {
    width: 20,
    backgroundColor: colors.accent,
  },
  pressed: {
    opacity: 0.72,
  },
  lightbox: {
    flex: 1,
    backgroundColor: "#000000",
  },
  lightboxTop: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  lightboxTitle: {
    ...typography.bodyMedium,
    color: "#FFFFFF",
  },
  lightboxCounter: {
    ...typography.caption,
    color: "rgba(255,255,255,0.75)",
  },
  lightboxClose: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  lightboxCloseText: {
    color: "#FFFFFF",
    fontSize: 18,
  },
  lightboxBottom: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    bottom: 0,
    gap: spacing.sm,
    alignItems: "flex-start",
  },
  lightboxLikePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "rgba(255,255,255,0.16)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
  },
  lightboxCaption: {
    ...typography.caption,
    color: "rgba(255,255,255,0.88)",
    backgroundColor: "rgba(0,0,0,0.48)",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.md,
    overflow: "hidden",
  },
});
