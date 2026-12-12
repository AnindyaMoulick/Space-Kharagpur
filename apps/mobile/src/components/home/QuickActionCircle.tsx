import { Pressable, StyleSheet, Text, View } from "react-native";
import { Link, type Href } from "expo-router";
import { spacing, typography } from "@space-kharagpur/ui";
import { useHomeStyles, type HomeColors } from "../../constants/homeTheme";

const CIRCLE_SIZE = 72;

/**
 * One entry in the quick-actions strip: a deep-bronze circle with an
 * illustrated glyph centered in it and the label underneath in bronze.
 *
 * Every circle is the same `primaryDark` — the icon distinguishes them, not
 * the fill. (The previous design gave each action its own hue, which made
 * the strip read as a set of unrelated buttons instead of one row.)
 */
export function QuickActionCircle({ label, icon, href }: { label: string; icon: string; href: Href }) {
  const styles = useHomeStyles(makeStyles);
  return (
    <Link href={href} asChild>
      <Pressable
        style={({ pressed }) => [styles.item, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <View style={styles.circle}>
          <Text style={styles.icon}>{icon}</Text>
        </View>
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    </Link>
  );
}

const makeStyles = (homeColors: HomeColors) =>
  StyleSheet.create({
  item: {
    width: CIRCLE_SIZE + spacing.md,
    alignItems: "center",
  },
  pressed: {
    opacity: 0.7,
  },
  circle: {
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    borderRadius: CIRCLE_SIZE / 2,
    backgroundColor: homeColors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  icon: {
    fontSize: 30,
  },
  label: {
    ...typography.label,
    color: homeColors.heading,
    marginTop: spacing.sm,
    textAlign: "center",
  },
});
