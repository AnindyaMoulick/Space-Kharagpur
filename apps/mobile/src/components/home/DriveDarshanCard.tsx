import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { radii, spacing, typography } from "@space-kharagpur/ui";
import { useHomeColors, useHomeStyles, type HomeColors } from "../../constants/homeTheme";
import { DrivePhoto } from "../darshan/DrivePhoto";
import type { DarshanDay } from "../../utils/driveDarshan";

/** 16:10, the same band the Darshan hero always used on the home screen. */
const ASPECT = 16 / 10;

/**
 * The home screen's Darshan card: the day's first photo from Google Drive.
 * Tapping it opens the full gallery. While nothing has loaded yet it shows a
 * quiet placeholder, never an empty gap.
 */
export function DriveDarshanCard({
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
  const first = day?.photos[0];
  const count = day?.photos.length ?? 0;

  return (
    <Pressable
      onPress={() => router.push("/darshan")}
      accessibilityRole="button"
      accessibilityLabel="Open today's Darshan photos"
      style={({ pressed }) => [styles.wrapper, { width, height: width / ASPECT }, pressed && styles.pressed]}
    >
      {first ? (
        <>
          <DrivePhoto photo={first} style={StyleSheet.absoluteFill} spinnerColor={homeColors.accent} />
          {count > 1 ? (
            <View style={styles.countPill}>
              <Text style={styles.countText}>{`1 / ${count}`}</Text>
            </View>
          ) : null}
        </>
      ) : (
        <View style={styles.placeholder}>
          <Text style={styles.placeholderGlyph}>🪔</Text>
          <Text style={styles.placeholderText}>
            {isLoading ? "Loading Darshan…" : "Darshan photos will appear here"}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const makeStyles = (homeColors: HomeColors) =>
  StyleSheet.create({
    wrapper: {
      borderRadius: radii.lg,
      overflow: "hidden",
      backgroundColor: homeColors.surfaceIce,
    },
    pressed: {
      opacity: 0.9,
    },
    countPill: {
      position: "absolute",
      right: spacing.md,
      bottom: spacing.md,
      backgroundColor: "rgba(0,0,0,0.55)",
      borderRadius: radii.full,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
    },
    countText: {
      ...typography.caption,
      color: "#FFFFFF",
    },
    placeholder: {
      flex: 1,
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
