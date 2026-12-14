import { useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { radii, spacing, typography } from "@space-kharagpur/ui";
import { useThemedStyles } from "../../../../theme/ThemeProvider";
import type { AppTheme } from "../../../../theme/themes";
import { findClassPlaylist } from "../../../../constants/youtubePlaylists";
import { useYoutubePlaylist } from "../../../../hooks/useYoutubePlaylist";
import { EmbedPlayer } from "../../../../components/classes/youtube/EmbedPlayer";
import { fetchVideo, formatVideoDate, youtubeWatchUrl } from "../../../../utils/youtubeApi";

/** Descriptions longer than this start collapsed behind "Read more". */
const COLLAPSED_LINES = 4;

/**
 * Plays one class in the app with YouTube's embed player. Title, date and
 * description come from the playlist already loaded; if it isn't (opened
 * from a link), the video's details are fetched on their own.
 */
export default function WatchScreen() {
  const { videoId, playlistId } = useLocalSearchParams<{ videoId: string; playlistId?: string }>();
  const styles = useThemedStyles(makeStyles);
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const [expanded, setExpanded] = useState(false);
  const [needsMore, setNeedsMore] = useState(false);

  const { videos } = useYoutubePlaylist(findClassPlaylist(playlistId));
  const fromPlaylist = videos.find((v) => v.id === videoId);
  const single = useQuery({
    queryKey: ["youtube-video", videoId],
    queryFn: () => fetchVideo(videoId),
    enabled: Boolean(videoId) && !fromPlaylist,
    staleTime: Infinity,
  });
  const video = fromPlaylist ?? single.data ?? null;

  // Turned sideways: the player fills the screen.
  const playerStyle = landscape ? { width, height } : { width, height: Math.round((width * 9) / 16) };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: "", headerShown: !landscape }} />
      <View style={[styles.player, playerStyle]}>
        <EmbedPlayer videoId={videoId} />
      </View>
      {landscape ? null : (
        <ScrollView contentContainerStyle={styles.details}>
          <Text style={styles.title}>{video?.title ?? (single.isLoading ? "Loading…" : "")}</Text>
          {video?.publishedAt ? <Text style={styles.date}>{formatVideoDate(video.publishedAt)}</Text> : null}

          <Pressable
            onPress={() => Linking.openURL(youtubeWatchUrl(videoId))}
            style={({ pressed }) => [styles.youtubeButton, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
          >
            <Text style={styles.youtubeButtonText}>▶ Open in YouTube</Text>
          </Pressable>

          {video?.description ? (
            <View style={styles.descriptionCard}>
              <Text
                style={styles.description}
                numberOfLines={expanded ? undefined : COLLAPSED_LINES}
                onTextLayout={(e) => {
                  if (!expanded && e.nativeEvent.lines.length >= COLLAPSED_LINES) setNeedsMore(true);
                }}
              >
                {video.description}
              </Text>
              {needsMore ? (
                <Pressable onPress={() => setExpanded((x) => !x)} hitSlop={8} accessibilityRole="button">
                  <Text style={styles.readMore}>{expanded ? "Show less" : "Read more"}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.background },
    player: { backgroundColor: "#000" },
    details: { padding: spacing.md, gap: spacing.sm, paddingBottom: spacing.xxl },
    title: { ...typography.h3, color: t.text },
    date: { ...typography.caption, color: t.textSecondary },
    youtubeButton: {
      alignSelf: "flex-start",
      backgroundColor: t.button,
      borderRadius: radii.full,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      marginTop: spacing.xs,
    },
    youtubeButtonText: { ...typography.label, color: t.buttonText },
    descriptionCard: {
      backgroundColor: t.surface,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: t.divider,
      padding: spacing.md,
      gap: spacing.xs,
      marginTop: spacing.sm,
    },
    description: { ...typography.body, color: t.text },
    readMore: { ...typography.label, color: t.accent },
  });
