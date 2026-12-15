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
import { radii, spacing, typography } from "@space-kharagpur/ui";
import { useHomeColors, useHomeStyles, type HomeColors } from "../../constants/homeTheme";
import { DrivePhoto } from "../darshan/DrivePhoto";
import type { DarshanDay, DarshanPhoto } from "../../utils/driveDarshan";

/** Darshan photographs are shot 4:3. */
const ASPECT = 4 / 3;
/** Each card takes this share of the row, so the next photo peeks in beside it. */
const CARD_SHARE = 0.84;

/**
 * The home screen's Darshan photos: every photo of the day side by side in a
 * horizontal row that snaps card by card, with dots underneath, like the
 * announcements carousel. Tapping a photo opens it full screen for zooming.
 * Before any photo exists it shows a quiet placeholder, never an empty gap.
 */
export function DriveDarshanCarousel({
  day,
  isLoading,
  width,
}: {
  day: DarshanDay | null;
  isLoading: boolean;
  /** The screen's width; the row runs edge to edge. */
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
      <View style={[styles.placeholder, { marginHorizontal: spacing.lg, height: (width - spacing.lg * 2) / (16 / 10) }]}>
        <Text style={styles.placeholderGlyph}>🪔</Text>
        <Text style={styles.placeholderText}>
          {isLoading ? "Loading Darshan…" : "Darshan photos will appear here"}
        </Text>
      </View>
    );
  }

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.min(photos.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / step)));
    if (next !== index) setIndex(next);
  };

  const open = (i: number) => router.push({ pathname: "/darshan", params: { start: String(i) } });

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
            style={({ pressed }) => [styles.card, { width: cardWidth, height: cardHeight }, pressed && styles.pressed]}
          >
            <DrivePhoto photo={item} style={StyleSheet.absoluteFill} spinnerColor={homeColors.accent} />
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
    card: {
      borderRadius: radii.lg,
      overflow: "hidden",
      backgroundColor: homeColors.surfaceIce,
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
      backgroundColor: homeColors.accent,
      width: 18,
    },
    placeholder: {
      borderRadius: radii.lg,
      backgroundColor: homeColors.surfaceIce,
      alignItems: "center",
      justifyContent: "center",
      gap: spacing.sm,
      padding: spacing.lg,
    },
    placeholderGlyph: {
      fontSize: 32,
    },
    placeholderText: {
      ...typography.body,
      color: homeColors.body,
      textAlign: "center",
    },
  });
