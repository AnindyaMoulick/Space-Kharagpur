import type { StyleProp, ViewStyle } from "react-native";
import { StyleSheet, Text, View } from "react-native";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import type { DarshanSlot } from "@space-kharagpur/api";
import { formatSlotLabel } from "../../constants/darshan";

/**
 * "Mangala Aarti · 4:30 AM" in gold on a dark maroon-toned backdrop, per
 * spec. The theme (packages/ui/src/theme.ts) has no literal "maroon" —
 * neutral[900] is the closest dark, warm-neutral tone it defines, so
 * that's what backs this rather than introducing a one-off hex value.
 */
export function SlotBadge({ slot, style }: { slot: DarshanSlot; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.badge, style]}>
      <Text style={styles.text}>{formatSlotLabel(slot)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    backgroundColor: colors.neutral[900],
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  text: {
    ...typography.label,
    color: colors.gold[500],
  },
});
