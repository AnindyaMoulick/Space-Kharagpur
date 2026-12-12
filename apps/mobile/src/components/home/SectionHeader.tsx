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
}: {
  title: string;
  href?: Href;
  onPress?: () => void;
  actionLabel?: string;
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
    flex: 1,
  },
  action: {
    ...typography.label,
    fontSize: 13,
    color: homeColors.heading,
    textDecorationLine: "underline",
  },
});
