import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { radii, typography } from "@space-kharagpur/ui";
import { useHomeColors, useHomeStyles, type HomeColors } from "../../constants/homeTheme";
import { TempleActionIcon } from "./TempleMotifs";

export const QUICK_ACTION_CIRCLE = 56;
export const QUICK_ACTION_WIDTH = 74;

/**
 * Refined temple medallion button for the Home quick-actions dock:
 * double-ringed surface with bespoke sacred line icon and crisp label.
 */
export function QuickActionCircle({
  actionKey,
  label,
  href,
}: {
  actionKey: string;
  label: string;
  /** Kept optional for any callers still passing legacy emoji strings. */
  icon?: string;
  href: Href;
}) {
  const homeColors = useHomeColors();
  const styles = useHomeStyles(makeStyles);
  return (
    <Pressable
      onPress={() => router.push(href)}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={styles.outerRing}>
        <View style={styles.circle}>
          <TempleActionIcon actionKey={actionKey} color={homeColors.accent} size={23} />
        </View>
      </View>
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const makeStyles = (homeColors: HomeColors) =>
  StyleSheet.create({
    item: {
      width: QUICK_ACTION_WIDTH,
      alignItems: "center",
    },
    pressed: {
      opacity: 0.72,
      transform: [{ scale: 0.96 }],
    },
    outerRing: {
      width: QUICK_ACTION_CIRCLE,
      height: QUICK_ACTION_CIRCLE,
      borderRadius: radii.lg + 2,
      padding: 3,
      borderWidth: 1,
      borderColor: homeColors.border,
      backgroundColor: homeColors.surface,
    },
    circle: {
      flex: 1,
      borderRadius: radii.lg - 1,
      backgroundColor: homeColors.accentSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    label: {
      ...typography.label,
      fontSize: 11.5,
      lineHeight: 15,
      color: homeColors.heading,
      marginTop: 7,
      textAlign: "center",
    },
  });
