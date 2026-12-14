import { useEffect, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { radii, spacing, typography } from "@space-kharagpur/ui";
import { useTheme, useThemedStyles } from "../../../theme/ThemeProvider";
import type { AppTheme } from "../../../theme/themes";
import { formatVideoDate, type YoutubeErrorKind, type YoutubeVideo } from "../../../utils/youtubeApi";

/** A softly pulsing grey block, for first-load skeletons. */
export function Shimmer({ style }: { style: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const [opacity] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 650, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.5, duration: 650, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View style={[{ backgroundColor: theme.surfaceMuted, borderRadius: radii.md, opacity }, style]} />;
}

/** 16:9 thumbnail. expo-image loads it only once the card is rendered. */
export function Thumb({ uri, style }: { uri: string | null; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View style={[{ aspectRatio: 16 / 9, borderRadius: radii.md, overflow: "hidden", backgroundColor: theme.surfaceMuted }, style]}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} recyclingKey={uri} />
      ) : null}
    </View>
  );
}

/** Small card in a playlist's horizontal preview row. */
export function VideoTile({ video, width, onPress }: { video: YoutubeVideo; width: number; onPress: () => void }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [{ width }, pressed && { opacity: 0.8 }]}
      accessibilityRole="button"
      accessibilityLabel={`Play ${video.title}`}
    >
      <Thumb uri={video.thumbnail} />
      <Text style={styles.tileTitle} numberOfLines={2}>
        {video.title}
      </Text>
    </Pressable>
  );
}

/** Full-width row in a playlist's list. */
export function VideoRow({ video, onPress }: { video: YoutubeVideo; onPress: () => void }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={`Play ${video.title}`}
    >
      <Thumb uri={video.thumbnail} />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={2}>
          {video.title}
        </Text>
        {video.publishedAt ? <Text style={styles.rowDate}>{formatVideoDate(video.publishedAt)}</Text> : null}
      </View>
    </Pressable>
  );
}

/** One-line note above a list: offline, quota, etc. */
export function StatusNote({ kind }: { kind: YoutubeErrorKind | null }) {
  const styles = useThemedStyles(makeStyles);
  if (!kind) return null;
  const text =
    kind === "offline"
      ? "No internet connection – showing saved classes"
      : "Couldn't refresh from YouTube right now – showing saved classes";
  return (
    <View style={styles.note}>
      <Text style={styles.noteText}>{text}</Text>
    </View>
  );
}

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    tileTitle: { ...typography.caption, color: t.text, marginTop: spacing.xs, lineHeight: 17 },
    row: {
      backgroundColor: t.surface,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: t.divider,
      padding: spacing.sm,
      gap: spacing.sm,
    },
    rowText: { paddingHorizontal: spacing.xs, paddingBottom: spacing.xs, gap: 2 },
    rowTitle: { ...typography.bodyMedium, color: t.text },
    rowDate: { ...typography.caption, color: t.textSecondary },
    note: {
      backgroundColor: t.accentSoft,
      borderRadius: radii.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    noteText: { ...typography.caption, color: t.text, textAlign: "center" },
  });
