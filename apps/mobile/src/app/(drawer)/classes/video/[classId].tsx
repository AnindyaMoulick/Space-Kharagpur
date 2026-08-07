import { Linking, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { useClass } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { YoutubePlayer } from "../../../../components/YoutubePlayer";

// Caps the player's width even on a wide desktop browser, so a 16:9 video
// never blows up to an absurd size just because the window is wide — this
// alone keeps it from exceeding the page, no size controls needed.
const MAX_PLAYER_WIDTH = 960;

// Plays inline in the app, same as WhatsApp's in-chat video preview — with
// a plain link out to YouTube for anyone who'd rather watch it there.
export default function ClassDetailScreen() {
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const { data: schoolClass, isLoading, error } = useClass(classId);
  const { width: windowWidth } = useWindowDimensions();

  if (isLoading || !schoolClass) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>{error ? "Couldn't load this class." : "Loading…"}</Text>
      </View>
    );
  }

  const playerWidth = Math.min(windowWidth, MAX_PLAYER_WIDTH);
  const playerHeight = playerWidth / (16 / 9);

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: schoolClass.title }} />
      <View style={styles.playerBackdrop}>
        <View style={{ width: playerWidth, height: playerHeight }}>
          <YoutubePlayer youtubeId={schoolClass.youtube_id} />
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{schoolClass.title}</Text>
        {schoolClass.tag ? (
          <View style={styles.tagChip}>
            <Text style={styles.tagChipText}>{schoolClass.tag}</Text>
          </View>
        ) : null}
        <Pressable
          onPress={() => Linking.openURL(`https://www.youtube.com/watch?v=${schoolClass.youtube_id}`)}
        >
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
  tagChip: {
    alignSelf: "flex-start",
    marginTop: spacing.sm,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.neutral[100],
  },
  tagChipText: {
    ...typography.label,
    color: colors.neutral[600],
  },
  youtubeLink: {
    ...typography.label,
    color: colors.saffron[600],
    marginTop: spacing.md,
  },
});
