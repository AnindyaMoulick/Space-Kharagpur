import { useEffect, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import {
  classCategoryLabel,
  resolveChapters,
  useClass,
  useClassSections,
  youtubeWatchUrl,
  useCan,
} from "@space-kharagpur/api";
import { radii, spacing, videoColors, videoTypography } from "@space-kharagpur/ui";
import { VideoPlayer } from "../../../../components/classes/VideoPlayer";
import {
  formatDuration,
  formatPublishedAt,
  formatViewCount,
} from "../../../../utils/videoFormat";
import { readProgress, writeProgress } from "../../../../utils/videoProgress";

// Caps the player's width even on a wide desktop browser, so a 16:9 video
// never blows up to an absurd size just because the window is wide — this
// alone keeps it from exceeding the page, no size controls needed.
const MAX_PLAYER_WIDTH = 960;

/** Position is written at most this often — every tick would be 4 writes a second. */
const PROGRESS_WRITE_MS = 5000;

// Plays inline in the app, on the section's own player: YouTube's embed for
// playback, every control drawn by the app (components/classes/VideoPlayer).
export default function ClassDetailScreen() {
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const { data: schoolClass, isLoading, error } = useClass(classId);
  const { data: sections } = useClassSections();
  const canManage = useCan().can("manage_classes");
  const { width: windowWidth } = useWindowDimensions();

  /**
   * Where this devotee got to last time. Undefined until the read
   * finishes — the player takes a start position at construction, so it
   * cannot be mounted before the answer is in.
   */
  const [startAt, setStartAt] = useState<number | null>(null);
  const lastWriteAt = useRef(0);

  useEffect(() => {
    if (!classId) return;
    let cancelled = false;
    readProgress(classId).then((saved) => {
      if (cancelled) return;
      setStartAt(saved?.position ?? 0);
    });
    return () => {
      cancelled = true;
    };
  }, [classId]);

  const handleProgress = (positionSeconds: number, durationSeconds: number) => {
    if (!classId || durationSeconds <= 0) return;
    const now = Date.now();
    if (now - lastWriteAt.current < PROGRESS_WRITE_MS) return;
    lastWriteAt.current = now;
    // Fire and forget: a failed resume write costs a resume position, and
    // nothing on screen should wait on it.
    void writeProgress(classId, positionSeconds, durationSeconds);
  };

  if (isLoading || !schoolClass) {
    return (
      <View style={styles.centered}>
        <Text style={[styles.note, error && styles.noteError]}>
          {error ? "Couldn't load this class." : "Loading…"}
        </Text>
      </View>
    );
  }

  const playerWidth = Math.min(windowWidth, MAX_PLAYER_WIDTH);
  const playerHeight = playerWidth / (16 / 9);
  const duration = formatDuration(schoolClass.duration_s);

  // "Bhagavad Gita · Chapter 1" — where this class sits in the Video
  // section. A synced video not filed into a section yet has neither.
  const section = (sections ?? []).find((item) => item.id === schoolClass.section_id) ?? null;
  const breadcrumb = section
    ? `${classCategoryLabel(section.category)} · ${section.name}`
    : schoolClass.category
      ? classCategoryLabel(schoolClass.category)
      : null;

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: schoolClass.title }} />
      <View style={styles.playerBackdrop}>
        <View style={{ width: playerWidth, height: playerHeight }}>
          {/* Held until the resume position is known — the player takes it
              at construction, and remounting to apply it would restart
              playback in front of whoever just pressed play. */}
          {startAt === null ? (
            <View style={styles.playerPlaceholder} />
          ) : (
            <VideoPlayer
              youtubeId={schoolClass.youtube_id}
              chapters={resolveChapters(schoolClass)}
              startAt={startAt}
              onProgress={handleProgress}
              onDismiss={() => router.back()}
            />
          )}
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>{schoolClass.title}</Text>

        {/* Every number here is mono. That is the section's one typographic
            rule, and this line is where it shows most. */}
        <Text style={styles.meta}>
          {formatViewCount(schoolClass.view_count)} views
          <Text style={styles.metaSeparator}> / </Text>
          {formatPublishedAt(schoolClass.published_at ?? schoolClass.created_at)}
          {duration ? (
            <>
              <Text style={styles.metaSeparator}> / </Text>
              {duration}
            </>
          ) : null}
        </Text>

        {breadcrumb ? (
          <View style={styles.tagChip}>
            <Text style={styles.tagChipText}>{breadcrumb.toUpperCase()}</Text>
          </View>
        ) : null}

        {schoolClass.description ? (
          <Text style={styles.description}>{schoolClass.description}</Text>
        ) : null}

        <Pressable
          onPress={() => Linking.openURL(youtubeWatchUrl(schoolClass.youtube_id))}
          accessibilityRole="link"
        >
          <Text style={styles.youtubeLink}>OPEN IN YOUTUBE ↗</Text>
        </Pressable>
        {/* Editing from here is the shortest path for the case it exists
            for: an admin watching a synced video and realising which
            section it belongs in. */}
        {canManage ? (
          <Pressable
            style={({ pressed }) => [styles.editButton, pressed && styles.editButtonPressed]}
            onPress={() => router.push({ pathname: "/classes/video/create", params: { classId: schoolClass.id } })}
            accessibilityRole="button"
          >
            <Text style={styles.editButtonText}>EDIT CLASS</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: videoColors.bg,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    backgroundColor: videoColors.bg,
  },
  note: {
    ...videoTypography.body,
    color: videoColors.inkMute,
  },
  noteError: {
    color: videoColors.danger,
  },
  playerBackdrop: {
    // Black, not the page colour: this is the letterbox around the video,
    // and peach bars beside a 16:9 frame look like a rendering fault.
    backgroundColor: "#000",
    alignItems: "center",
  },
  playerPlaceholder: {
    flex: 1,
    backgroundColor: "#000",
  },
  content: {
    padding: spacing.lg,
    gap: spacing.sm,
    paddingBottom: spacing.huge,
  },
  title: {
    ...videoTypography.title,
    fontSize: 20,
    lineHeight: 26,
    color: videoColors.ink,
  },
  meta: {
    ...videoTypography.meta,
    color: videoColors.inkMute,
  },
  metaSeparator: {
    color: videoColors.inkFaint,
  },
  description: {
    ...videoTypography.body,
    color: videoColors.inkMute,
    marginTop: spacing.sm,
  },
  tagChip: {
    alignSelf: "flex-start",
    marginTop: spacing.sm,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: videoColors.hairline,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: videoColors.surface,
  },
  tagChipText: {
    ...videoTypography.label,
    color: videoColors.inkMute,
  },
  youtubeLink: {
    ...videoTypography.label,
    color: videoColors.accent,
    marginTop: spacing.md,
  },
  editButton: {
    alignSelf: "flex-start",
    marginTop: spacing.lg,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: videoColors.hairline,
    backgroundColor: videoColors.surface,
    paddingHorizontal: spacing.md,
    minHeight: 36,
    justifyContent: "center",
  },
  editButtonPressed: {
    backgroundColor: videoColors.surface2,
  },
  editButtonText: {
    ...videoTypography.label,
    color: videoColors.inkMute,
  },
});
