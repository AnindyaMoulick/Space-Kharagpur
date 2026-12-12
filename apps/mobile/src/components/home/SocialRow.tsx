import { Linking, Pressable, StyleSheet, View } from "react-native";
import { radii, shadows, spacing } from "@space-kharagpur/ui";
import { useHomeColors, useHomeStyles, type HomeColors } from "../../constants/homeTheme";
import { SocialGlyph } from "../icons/SocialGlyphs";
import type { SocialLink } from "../../constants/home";

/**
 * One white card holding the row of social buttons — rounded squares filled
 * a soft cyan with the outline glyph in the home accent (see homeTheme).
 *
 * The chips are centered and wrap rather than spreading edge to edge: the
 * row currently holds two links, and `space-between` would pin them to
 * opposite corners of the card with a gap the width of the screen between.
 */
export function SocialRow({ links }: { links: readonly SocialLink[] }) {
  const homeColors = useHomeColors();
  const styles = useHomeStyles(makeStyles);
  return (
    <View style={styles.card}>
      {links.map((link) => (
        <Pressable
          key={link.key}
          onPress={() => Linking.openURL(link.url)}
          accessibilityRole="link"
          accessibilityLabel={link.label}
          style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
        >
          <SocialGlyph name={link.glyph} color={homeColors.accent} />
        </Pressable>
      ))}
    </View>
  );
}

const makeStyles = (homeColors: HomeColors) =>
  StyleSheet.create({
  card: {
    marginHorizontal: spacing.lg,
    backgroundColor: homeColors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: spacing.lg,
    borderWidth: 1,
    borderColor: homeColors.border,
    ...shadows.card,
  },
  chip: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: homeColors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  chipPressed: {
    opacity: 0.7,
  },
});
