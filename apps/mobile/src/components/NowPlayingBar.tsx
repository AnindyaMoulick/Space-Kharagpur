import { Pressable, StyleSheet, Text, View } from "react-native";
import type { AudioPlayer, AudioStatus } from "expo-audio";
import type { AudioTrack } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

/** Sticky bottom bar for whichever track useTrackPlayer() currently has loaded. */
export function NowPlayingBar({
  track,
  player,
  status,
}: {
  track: AudioTrack;
  player: AudioPlayer;
  status: AudioStatus;
}) {
  return (
    <View style={styles.bar}>
      <Pressable
        style={styles.playButton}
        onPress={() => (status.playing ? player.pause() : player.play())}
        accessibilityRole="button"
        accessibilityLabel={status.playing ? "Pause" : "Play"}
      >
        <Text style={styles.playButtonText}>{status.playing ? "⏸" : "▶"}</Text>
      </Pressable>
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={1}>
          {track.title}
        </Text>
        <Text style={styles.time}>
          {formatTime(status.currentTime)} / {formatTime(status.duration)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.neutral[0],
    borderTopWidth: 1,
    borderTopColor: colors.neutral[200],
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  playButton: {
    width: 40,
    height: 40,
    borderRadius: radii.full,
    backgroundColor: colors.saffron[500],
    alignItems: "center",
    justifyContent: "center",
  },
  playButtonText: {
    fontSize: 16,
    color: colors.neutral[0],
  },
  info: {
    flex: 1,
  },
  title: {
    ...typography.bodyMedium,
    color: colors.text,
  },
  time: {
    ...typography.caption,
    color: colors.neutral[500],
    marginTop: 2,
  },
});
