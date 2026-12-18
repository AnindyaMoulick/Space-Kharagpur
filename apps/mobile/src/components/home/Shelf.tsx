import { FlatList, StyleSheet, View, type ListRenderItem } from "react-native";
import type { Href } from "expo-router";
import { spacing } from "@space-kharagpur/ui";
import { useHomeWidth } from "../../constants/homeTheme";
import { SectionHeader } from "./SectionHeader";

export const SHELF_EDGE = spacing.lg;
export const SHELF_GAP = spacing.md;

const PEEK_RATIO = 0.14;

/** The card width a shelf gives each item, clamped cleanly on wide web screens. */
export function useShelfCardWidth(): number {
  const width = useHomeWidth();
  return Math.round(width - SHELF_EDGE * 2 - width * PEEK_RATIO);
}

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
