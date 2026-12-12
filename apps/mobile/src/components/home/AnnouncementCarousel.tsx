import { useState } from "react";
import {
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { Linking } from "react-native";
import { radii, shadows, spacing } from "@space-kharagpur/ui";
import { useHomeStyles, type HomeColors } from "../../constants/homeTheme";
import type { Announcement } from "../../constants/home";

/** Poster proportions — taller than a banner, shorter than a portrait card. */
const ASPECT = 16 / 9;

/**
 * Full-width poster carousel with dot pagination underneath.
 *
 * Paging (not free scrolling) with `pagingEnabled`: an announcement poster
 * is a whole unit, so a half-scrolled position is never a useful place to
 * stop — unlike the shelves below, which deliberately peek the next card.
 */
export function AnnouncementCarousel({ items }: { items: readonly Announcement[] }) {
  const styles = useHomeStyles(makeStyles);
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);

  if (items.length === 0) return null;

  const cardWidth = width - spacing.lg * 2;

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / width);
    if (next !== index) setIndex(next);
  };

  return (
    <View style={styles.wrapper}>
      <FlatList
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        data={items}
        keyExtractor={(item) => item.key}
        onScroll={onScroll}
        scrollEventThrottle={16}
        renderItem={({ item }) => (
          <View style={{ width }}>
            <Pressable
              style={styles.slide}
              onPress={item.url ? () => Linking.openURL(item.url as string) : undefined}
              accessibilityRole={item.url ? "link" : "image"}
              accessibilityLabel={item.title}
            >
              <Image
                source={{ uri: item.imageUrl }}
                style={[styles.poster, { width: cardWidth, height: cardWidth / ASPECT }]}
              />
            </Pressable>
          </View>
        )}
      />
      {items.length > 1 ? (
        <View style={styles.dots}>
          {items.map((item, i) => (
            <View key={item.key} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (homeColors: HomeColors) =>
  StyleSheet.create({
  wrapper: {
    marginBottom: spacing.xl,
  },
  slide: {
    paddingHorizontal: spacing.lg,
  },
  poster: {
    borderRadius: radii.lg,
    backgroundColor: homeColors.surfaceIce,
    borderWidth: 1,
    borderColor: homeColors.border,
    ...shadows.card,
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: spacing.xs + 2,
    marginTop: spacing.md,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: radii.full,
    backgroundColor: homeColors.surface,
  },
  dotActive: {
    backgroundColor: homeColors.heading,
    width: 18,
  },
});
