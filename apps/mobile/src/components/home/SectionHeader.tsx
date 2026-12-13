import { Pressable, StyleSheet, Text, View } from "react-native";
import { Link, type Href } from "expo-router";
import { spacing, typography } from "@space-kharagpur/ui";
import { useHomeStyles, type HomeColors } from "../../constants/homeTheme";

/**
 * The row that opens every shelf on the home screen: display-serif title on
 * the left, optional gold "See All" on the right.
 *
 * `href` and `onPress` are alternatives — pass whichever fits. With neither,
 * the link is simply not rendered, which is how a shelf with nowhere deeper
 * to go (the status banner, Social Media) uses this.
 */
export function SectionHeader({
  title,
  href,
  onPress,
  actionLabel = "See All",
  onAdd,
  addLabel = "Add",
}: {
  title: string;
  href?: Href;
  onPress?: () => void;
  actionLabel?: string;
  /** Shows a small "+" right after the title (pass only for admins). */
  onAdd?: () => void;
  addLabel?: string;
}) {
  const styles = useHomeStyles(makeStyles);
  const action = href ? (
    <Link href={href} asChild>
      <Pressable accessibilityRole="link" hitSlop={8}>
        <Text style={styles.action}>{actionLabel}</Text>
      </Pressable>
    </Link>
  ) : onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8}>
      <Text style={styles.action}>{actionLabel}</Text>
    </Pressable>
  ) : null;

  return (
    <View style={styles.row}>
      <Text style={styles.title}>{title}</Text>
      {onAdd ? (
        <Pressable
          onPress={onAdd}
          accessibilityRole="button"
          accessibilityLabel={addLabel}
          style={({ pressed }) => [styles.add, pressed && styles.pressed]}
        >
          <View style={styles.addCircle}>
            <Text style={styles.addGlyph}>+</Text>
          </View>
        </Pressable>
      ) : null}
      <View style={styles.spacer} />
      {action}
    </View>
  );
}

const makeStyles = (homeColors: HomeColors) =>
  StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  title: {
    ...typography.sectionHeader,
    color: homeColors.heading,
    flexShrink: 1,
  },
  spacer: {
    flex: 1,
  },
  // 44px tap area around a 26px circle.
  add: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    marginVertical: -8,
  },
  addCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: homeColors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  addGlyph: {
    color: homeColors.surface,
    fontSize: 20,
    lineHeight: 22,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.7,
  },
  action: {
    ...typography.label,
    fontSize: 13,
    color: homeColors.heading,
    textDecorationLine: "underline",
  },
});
