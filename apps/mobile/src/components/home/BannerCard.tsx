import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { useHomeStyles, type HomeColors } from "../../constants/homeTheme";
import { BannerOrnaments } from "./PaisleyOrnament";

/**
 * Full-width announcement card: paisley in both top corners, a centered
 * display-serif title, and a pill chip underneath carrying the one detail
 * that matters ("Next: Darshan will close at 09:30 AM").
 *
 * Used for the darshan status banner and "Programs Near You" — anything
 * that's a statement rather than a list.
 */
export function BannerCard({
  title,
  pill,
  href,
  onPress,
  gapBelow,
}: {
  title: string;
  /** The chip under the title. Omit for a title-only banner. */
  pill?: string;
  href?: Href;
  onPress?: () => void;
  /** Overrides the standard bottom margin, in px. */
  gapBelow?: number;
}) {
  const styles = useHomeStyles(makeStyles);
  const wrapperStyle = [styles.wrapper, gapBelow !== undefined && { marginBottom: gapBelow }];
  const content = (
    <View style={styles.card}>
      <BannerOrnaments size={88} />
      <Text style={styles.title}>{title}</Text>
      {pill ? (
        <View style={styles.pill}>
          <Text style={styles.pillText}>{pill}</Text>
        </View>
      ) : null}
    </View>
  );

  // router.push rather than <Link asChild>: Link's Slot drops a style
  // *function* from its child, which is what made the linked Darshan banner
  // lose its side margins and run edge to edge.
  const handlePress = href ? () => router.push(href) : onPress;
  if (handlePress) {
    return (
      <Pressable onPress={handlePress} style={({ pressed }) => [wrapperStyle, pressed && styles.pressed]}>
        {content}
      </Pressable>
    );
  }
  return <View style={wrapperStyle}>{content}</View>;
}

const makeStyles = (homeColors: HomeColors) =>
  StyleSheet.create({
  wrapper: {
    paddingHorizontal: spacing.lg,
    // The home page's one gap between sections.
    marginBottom: spacing.xl,
  },
  pressed: {
    opacity: 0.9,
  },
  card: {
    backgroundColor: homeColors.surface,
    borderRadius: radii.lg,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
    // Required, or the corner paisley draws past the rounded corners.
    overflow: "hidden",
    borderWidth: 1,
    borderColor: homeColors.border,
    ...shadows.card,
  },
  title: {
    ...typography.bannerTitle,
    color: homeColors.heading,
    textAlign: "center",
  },
  pill: {
    marginTop: spacing.md,
    backgroundColor: homeColors.surfaceIce,
    borderRadius: radii.full,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  pillText: {
    ...typography.caption,
    color: homeColors.body,
    textAlign: "center",
  },
});
