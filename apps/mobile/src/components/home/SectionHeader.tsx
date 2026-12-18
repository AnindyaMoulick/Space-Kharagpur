import { Pressable, StyleSheet, Text, View } from "react-native";
import { Link, type Href } from "expo-router";
import { radii, spacing, typography } from "@space-kharagpur/ui";
import { useHomeColors, useHomeStyles, type HomeColors } from "../../constants/homeTheme";
import { SacredDot } from "./TempleMotifs";

/**
 * Editorial temple shelf header: sacred diamond ornament + Cormorant Garamond
 * display title, optional admin "+" button, and a refined pill "See All ›" link.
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
  onAdd?: () => void;
  addLabel?: string;
}) {
  const homeColors = useHomeColors();
  const styles = useHomeStyles(makeStyles);

  const actionContent = (
    <View style={styles.actionPill}>
      <Text style={styles.action}>{actionLabel} ›</Text>
    </View>
  );

  const action = href ? (
    <Link href={href} asChild>
      <Pressable
        accessibilityRole="link"
        hitSlop={8}
        style={({ pressed }) => pressed && styles.pressed}
      >
        {actionContent}
      </Pressable>
    </Link>
  ) : onPress ? (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => pressed && styles.pressed}
    >
      {actionContent}
    </Pressable>
  ) : null;

  return (
    <View style={styles.row}>
      <View style={styles.titleGroup}>
        <SacredDot color={homeColors.gold} />
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
      </View>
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
      paddingHorizontal: spacing.lg,
      marginBottom: spacing.md,
    },
    titleGroup: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flexShrink: 1,
    },
    title: {
      ...typography.sectionHeader,
      fontSize: 23,
      lineHeight: 29,
      color: homeColors.heading,
      flexShrink: 1,
    },
    spacer: {
      flex: 1,
    },
    add: {
      width: 40,
      height: 40,
      alignItems: "center",
      justifyContent: "center",
      marginVertical: -6,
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
      color: homeColors.onAccent,
      fontSize: 18,
      lineHeight: 20,
      fontWeight: "700",
    },
    pressed: {
      opacity: 0.72,
    },
    actionPill: {
      paddingHorizontal: 11,
      paddingVertical: 5,
      borderRadius: radii.full,
      backgroundColor: homeColors.goldSoft,
      borderWidth: 1,
      borderColor: homeColors.border,
    },
    action: {
      ...typography.label,
      fontSize: 12,
      color: homeColors.gold,
    },
  });
