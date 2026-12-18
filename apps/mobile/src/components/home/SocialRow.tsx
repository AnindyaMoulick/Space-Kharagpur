import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { useHomeColors, useHomeStyles, type HomeColors } from "../../constants/homeTheme";
import { SocialGlyph } from "../icons/SocialGlyphs";
import type { SocialLink } from "../../constants/home";

const SUBTITLES: Record<string, string> = {
  youtube: "Lectures & Kirtans",
  instagram: "Daily Darshan & Reels",
};

/**
 * Refined labeled community links row for YouTube & Instagram.
 */
export function SocialRow({ links }: { links: readonly SocialLink[] }) {
  const homeColors = useHomeColors();
  const styles = useHomeStyles(makeStyles);
  return (
    <View style={styles.row}>
      {links.map((link) => (
        <Pressable
          key={link.key}
          onPress={() => Linking.openURL(link.url)}
          accessibilityRole="link"
          accessibilityLabel={link.label}
          style={({ pressed }) => [styles.card, pressed && styles.pressed]}
        >
          <View style={styles.iconBox}>
            <SocialGlyph name={link.glyph} color={homeColors.accent} />
          </View>
          <View style={styles.textCol}>
            <Text style={styles.label} numberOfLines={1}>
              {link.label}
            </Text>
            <Text style={styles.sub} numberOfLines={1}>
              {SUBTITLES[link.key] ?? "Follow us"}
            </Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const makeStyles = (homeColors: HomeColors) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      paddingHorizontal: spacing.lg,
      gap: spacing.md,
    },
    card: {
      flex: 1,
      backgroundColor: homeColors.surface,
      borderRadius: radii.lg,
      padding: spacing.md,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm + 2,
      borderWidth: 1,
      borderColor: homeColors.border,
      ...shadows.card,
    },
    pressed: {
      opacity: 0.82,
      transform: [{ scale: 0.98 }],
    },
    iconBox: {
      width: 42,
      height: 42,
      borderRadius: radii.md,
      backgroundColor: homeColors.accentSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    textCol: {
      flex: 1,
      minWidth: 0,
    },
    label: {
      ...typography.cardTitle,
      fontSize: 14.5,
      lineHeight: 19,
      color: homeColors.heading,
    },
    sub: {
      ...typography.caption,
      fontSize: 11.5,
      lineHeight: 15,
      color: homeColors.body,
    },
  });
