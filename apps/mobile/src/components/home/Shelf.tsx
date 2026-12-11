import { FlatList, StyleSheet, View, useWindowDimensions, type ListRenderItem } from "react-native";
import type { Href } from "expo-router";
import { spacing } from "@space-kharagpur/ui";
import { SectionHeader } from "./SectionHeader";

/** Screen-edge padding, and the gap between cards in a shelf. */
export const SHELF_EDGE = spacing.lg;
export const SHELF_GAP = spacing.md;

/**
 * How much of the following card stays visible at the right edge. Roughly
 * 15% of the viewport: enough that the row reads as "there's more, swipe",
 * without the next card looking like a broken layout.
 */
const PEEK_RATIO = 0.15;

/** The card width a shelf gives each item, given the screen width. */
export function useShelfCardWidth(): number {
  const { width } = useWindowDimensions();
  return width - SHELF_EDGE * 2 - width * PEEK_RATIO;
}

/**
 * A titled, horizontally scrolling row of cards — the unit the home screen
 * is built out of.
 *
 * Snapping is on `cardWidth + gap`, so a swipe always lands with a card
 * flush against the left edge and the next one peeking at the right, rather
 * than stopping wherever the finger let go.
 */
export function Shelf<ItemT>({
  title,
  href,
  actionLabel,
  data,
  renderItem,
  keyExtractor,
  cardWidth,
}: {
  title: string;
  href?: Href;
  actionLabel?: string;
  data: readonly ItemT[];
  renderItem: ListRenderItem<ItemT>;
  keyExtractor: (item: ItemT, index: number) => string;
  /** Defaults to the standard peeking width; pass to override (e.g. taller portrait cards). */
  cardWidth?: number;
}) {
  const defaultWidth = useShelfCardWidth();
  const width = cardWidth ?? defaultWidth;

  if (data.length === 0) return null;

  return (
    <View style={styles.shelf}>
      <SectionHeader title={title} href={href} actionLabel={actionLabel} />
      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        data={data as ItemT[]}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        contentContainerStyle={styles.content}
        snapToInterval={width + SHELF_GAP}
        decelerationRate="fast"
        snapToAlignment="start"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  shelf: {
    marginBottom: spacing.xl,
  },
  content: {
    paddingHorizontal: SHELF_EDGE,
    gap: SHELF_GAP,
  },
});
