import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { useHomeColors, useHomeStyles, type HomeColors } from "../../constants/homeTheme";
import { BannerOrnaments } from "./PaisleyOrnament";
import { DiyaLampIcon } from "./TempleMotifs";

/**
 * Sacred sanctuary status card for Temple Darshan timings:
 * top gold trim, corner paisley watermarks, live open/closed status lamp badge,
 * Cormorant Garamond title, next-transition pill, and schedule link hint.
 */
export function BannerCard({
  title,
  pill,
  href,
  onPress,
  gapBelow,
  statusMode,
}: {
  title: string;
  pill?: string;
  href?: Href;
  onPress?: () => void;
  gapBelow?: number;
  /** Live status badge style: "open" (green), "closed" (amber), or omitted. */
  statusMode?: "open" | "closed" | "schedule";
}) {
  const homeColors = useHomeColors();
  const styles = useHomeStyles(makeStyles);
  const wrapperStyle = [styles.wrapper, gapBelow !== undefined && { marginBottom: gapBelow }];

  const isOpen = statusMode === "open";
  const isClosed = statusMode === "closed";
  const badgeBg = isOpen ? homeColors.liveOpenSoft : isClosed ? homeColors.liveClosedSoft : homeColors.goldSoft;
  const badgeFg = isOpen ? homeColors.liveOpen : isClosed ? homeColors.liveClosed : homeColors.gold;
  const badgeLabel = isOpen ? "DARSHAN OPEN" : isClosed ? "TEMPLE RESTING" : "DARSHAN TIMINGS";

  const content = (
    <View style={styles.card}>
      <View style={styles.topTrim} />
      <BannerOrnaments size={94} opacity={0.13} />

      <View style={[styles.statusBadge, { backgroundColor: badgeBg }]}>
        {statusMode === "open" || statusMode === "closed" ? (
          <View style={[styles.statusDot, { backgroundColor: badgeFg }]} />
        ) : null}
        <DiyaLampIcon color={badgeFg} flameColor={badgeFg} size={15} />
        <Text style={[styles.statusText, { color: badgeFg }]}>{badgeLabel}</Text>
      </View>

      <Text style={styles.title}>{title}</Text>

      {pill ? (
        <View style={styles.pill}>
          <Text style={styles.pillText}>{pill}</Text>
        </View>
      ) : null}

      {href || onPress ? (
        <Text style={styles.cta}>View Full Temple Schedule →</Text>
      ) : null}
    </View>
  );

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
      marginBottom: spacing.xl,
    },
    pressed: {
      opacity: 0.9,
      transform: [{ scale: 0.99 }],
    },
    card: {
      backgroundColor: homeColors.surface,
      borderRadius: radii.xl - 4,
      paddingTop: spacing.lg + 4,
      paddingBottom: spacing.lg,
      paddingHorizontal: spacing.lg,
      alignItems: "center",
      overflow: "hidden",
      borderWidth: 1,
      borderColor: homeColors.border,
      ...shadows.card,
    },
    topTrim: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      height: 3.5,
      backgroundColor: homeColors.gold,
    },
    statusBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: radii.full,
      marginBottom: spacing.sm + 2,
    },
    statusDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    statusText: {
      ...typography.label,
      fontSize: 10.5,
      letterSpacing: 1.1,
    },
    title: {
      ...typography.bannerTitle,
      fontSize: 25,
      lineHeight: 32,
      color: homeColors.heading,
      textAlign: "center",
    },
    pill: {
      marginTop: spacing.md,
      backgroundColor: homeColors.surfaceIce,
      borderRadius: radii.full,
      borderWidth: 1,
      borderColor: homeColors.border,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm - 1,
    },
    pillText: {
      ...typography.caption,
      color: homeColors.body,
      textAlign: "center",
    },
    cta: {
      ...typography.label,
      fontSize: 12,
      color: homeColors.gold,
      marginTop: spacing.md,
      letterSpacing: 0.2,
    },
  });
