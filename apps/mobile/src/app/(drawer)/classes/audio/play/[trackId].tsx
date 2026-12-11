import { Linking, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { useAudioTrack } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { YoutubePlayer } from "../../../../../components/YoutubePlayer";

// Same cap as the class detail screen, for the same reason: a 16:9 embed
// shouldn't blow up to fill a wide desktop browser window.
const MAX_PLAYER_WIDTH = 960;

/**
 * Player for a YouTube-sourced audio track. Uploaded tracks never reach
 * this screen — those stream from the storage bucket and play inline in the
 * list through expo-audio. A synced track has no file of its own, so it
 * plays through the YouTube embed, the same player the Video tab uses.
 *
 * Playback stops when this screen is left, which is why the list keeps
 * inline playback for uploaded audio rather than routing everything here.
 */
export default function AudioPlayScreen() {
  const { trackId } = useLocalSearchParams<{ trackId: string }>();
  const { data: track, isLoading, error } = useAudioTrack(trackId);
  const { width: windowWidth } = useWindowDimensions();

  if (isLoading || !track) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>{error ? "Couldn't load this audio." : "Loading…"}</Text>
      </View>
    );
  }

  if (!track.youtube_id) {
    return (
      <View style={styles.centered}>
        <Stack.Screen options={{ title: track.title }} />
        <Text style={typography.body}>This audio plays from the Audio list, not here.</Text>
      </View>
    );
  }

  const playerWidth = Math.min(windowWidth, MAX_PLAYER_WIDTH);
  const playerHeight = playerWidth / (16 / 9);

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: track.title }} />
      <View style={styles.playerBackdrop}>
        <View style={{ width: playerWidth, height: playerHeight }}>
          <YoutubePlayer youtubeId={track.youtube_id} />
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{track.title}</Text>
        <View style={styles.sourceChip}>
          <Text style={styles.sourceChipText}>From YouTube</Text>
        </View>
        <Pressable onPress={() => Linking.openURL(`https://www.youtube.com/watch?v=${track.youtube_id}`)}>
          <Text style={styles.youtubeLink}>Open in YouTube ↗</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  playerBackdrop: {
    backgroundColor: "#000",
    alignItems: "center",
  },
  content: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  title: {
    ...typography.h3,
    color: colors.text,
  },
  sourceChip: {
    alignSelf: "flex-start",
    marginTop: spacing.sm,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.neutral[100],
  },
  sourceChipText: {
    ...typography.label,
    color: colors.neutral[600],
  },
  youtubeLink: {
    ...typography.label,
    color: colors.saffron[600],
    marginTop: spacing.md,
  },
});
