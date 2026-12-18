import { useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { router } from "expo-router";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { useHomeColors, useHomeStyles, type HomeColors } from "../../constants/homeTheme";
import { DrivePhoto } from "../darshan/DrivePhoto";
import { DiyaLampIcon } from "./TempleMotifs";
import type { DarshanDay, DarshanPhoto } from "../../utils/driveDarshan";

const ASPECT = 4 / 3;
const CARD_SHARE = 0.86;

/**
 * Gallery-framed Daily Deity Darshan carousel with subtle gold frame border,
 * photo counter badge, and tap-to-zoom hint.
 */
export function DriveDarshanCarousel({
  day,
  isLoading,
  width,
}: {
  day: DarshanDay | null;
  isLoading: boolean;
  width: number;
}) {
  const styles = useHomeStyles(makeStyles);
  const homeColors = useHomeColors();
  const [index, setIndex] = useState(0);
  const photos = day?.photos ?? [];

  const single = photos.length <= 1;
  const cardWidth = single ? width - spacing.lg * 2 : Math.round((width - spacing.lg * 2) * CARD_SHARE);
  const cardHeight = Math.round(cardWidth / ASPECT);
  const step = cardWidth + spacing.md;

  if (photos.length === 0) {
    return (
      <View
        style={[
          styles.placeholder,
          { marginHorizontal: spacing.lg, height: Math.round((width - spacing.lg * 2) / (16 / 10)) },
        ]}
      >
        <View style={styles.placeholderIcon}>
          <DiyaLampIcon color={homeColors.gold} flameColor={homeColors.accent} size={30} />
        </View>
        <Text style={styles.placeholderTitle}>
          {isLoading ? "Preparing Today’s Darshan…" : "Daily Deity Darshan"}
        </Text>
        <Text style={styles.placeholderText}>
          {isLoading ? "Loading sacred photographs from the temple archive" : "Today’s sacred Darshan photos will appear here"}
        </Text>
      </View>
    );
  }

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.min(photos.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / step)));
    if (next !== index) setIndex(next);
  };

  const open = (i: number) =>
    router.push({
      pathname: "/darshan",
      params: { start: String(i), ...(day?.date ? { date: day.date } : {}) },
    });

  return (
    <View>
      <FlatList<DarshanPhoto>
        horizontal
        data={photos}
        keyExtractor={(item) => item.id}
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        disableIntervalMomentum
        contentContainerStyle={styles.row}
        onScroll={onScroll}
        scrollEventThrottle={16}
        renderItem={({ item, index: i }) => (
          <Pressable
            onPress={() => open(i)}
            accessibilityRole="imagebutton"
            accessibilityLabel={`Darshan photo ${i + 1} of ${photos.length}. Opens full screen.`}
            style={({ pressed }) => [styles.cardShadow, { width: cardWidth, height: cardHeight }, pressed && styles.pressed]}
          >
            <View style={styles.card}>
              <DrivePhoto photo={item} style={StyleSheet.absoluteFill} spinnerColor={homeColors.accent} />
              <Svg style={styles.bottomScrim} width="100%" height={70} pointerEvents="none">
                <Defs>
                  <LinearGradient id={`darshanFade-${i}`} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor="#000000" stopOpacity="0" />
                    <Stop offset="1" stopColor="#000000" stopOpacity="0.62" />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="100%" height="100%" fill={`url(#darshanFade-${i})`} />
              </Svg>
              {photos.length > 1 ? (
                <View style={styles.counterBadge}>
                  <Text style={styles.counterText}>
                    {i + 1} / {photos.length}
                  </Text>
                </View>
              ) : null}
              <Text style={styles.captionOverlay}>Tap for Full Darshan ›</Text>
            </View>
          </Pressable>
        )}
      />
      {photos.length > 1 ? (
        <View style={styles.dots}>
          {photos.map((p, i) => (
            <View key={p.id} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (homeColors: HomeColors) =>
  StyleSheet.create({
    row: {
      paddingHorizontal: spacing.lg,
      gap: spacing.md,
    },
    cardShadow: {
      borderRadius: radii.xl - 4,
      borderWidth: 1.5,
      borderColor: homeColors.border,
      backgroundColor: homeColors.surface,
      ...shadows.card,
    },
    card: {
      flex: 1,
      borderRadius: radii.xl - 5,
      overflow: "hidden",
      backgroundColor: homeColors.surfaceIce,
    },
    bottomScrim: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
    },
    counterBadge: {
      position: "absolute",
      top: spacing.md,
      right: spacing.md,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: radii.full,
      backgroundColor: "rgba(0, 0, 0, 0.52)",
    },
    counterText: {
      ...typography.label,
      fontSize: 11,
      color: "#FFFFFF",
    },
    captionOverlay: {
      position: "absolute",
      left: spacing.md + 2,
      bottom: spacing.md,
      ...typography.label,
      fontSize: 12,
      color: "#FFFFFF",
      letterSpacing: 0.3,
    },
    pressed: {
      opacity: 0.9,
    },
    dots: {
      flexDirection: "row",
      justifyContent: "center",
      gap: spacing.xs + 2,
      marginTop: spacing.md,
    },
    dot: {
      width: 7,
      height: 7,
      borderRadius: radii.full,
      backgroundColor: homeColors.accentSoft,
    },
    dotActive: {
      backgroundColor: homeColors.gold,
      width: 20,
    },
    placeholder: {
      borderRadius: radii.xl - 4,
      backgroundColor: homeColors.surface,
      borderWidth: 1,
      borderColor: homeColors.border,
      alignItems: "center",
      justifyContent: "center",
      gap: spacing.xs + 2,
      padding: spacing.xl,
      ...shadows.card,
    },
    placeholderIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: homeColors.goldSoft,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 4,
    },
    placeholderTitle: {
      ...typography.bannerTitle,
      fontSize: 20,
      lineHeight: 26,
      color: homeColors.heading,
      textAlign: "center",
    },
    placeholderText: {
      ...typography.caption,
      color: homeColors.body,
      textAlign: "center",
    },
  });
