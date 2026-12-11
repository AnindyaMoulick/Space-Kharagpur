import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { youtubeThumbnailUrl, type SchoolClass } from "@space-kharagpur/api";
import { playerColors, radii, spacing, videoColors, videoTypography } from "@space-kharagpur/ui";
import { formatDuration, formatPublishedAt, formatViewCount } from "../../utils/videoFormat";
import { isUnwatched, progressFraction, type VideoProgress } from "../../utils/videoProgress";

/**
 * One video, as it appears wherever videos are listed.
 *
 * Everything on it earns its place by answering a question someone actually
 * has in front of a list of classes: how long is it (the duration chip),
 * have I seen it (the tally dot), did I stop halfway (the resume bar), and
 * how old is it (the meta line). Nothing else is on the card.
 *
 * Mono numbers, accent for state that is currently true, red for unwatched
 * — see videoColors for the rule those two follow. The chrome drawn *on*
 * the thumbnail (duration chip, resume bar) uses playerColors instead,
 * since it sits over an image rather than over the page.
 */
export function VideoCard({
  item,
  progress,
  onPress,
  actions,
}: {
  item: SchoolClass;
  progress: VideoProgress | null;
  onPress: () => void;
  /** Admin controls, rendered under the meta line. */
  actions?: React.ReactNode;
}) {
  const duration = formatDuration(item.duration_s);
  const published = formatPublishedAt(item.published_at ?? item.created_at);
  const fraction = progressFraction(progress);
  const unwatched = isUnwatched(progress);

  return (
    <View style={styles.card}>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.pressable, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={
          duration ? `${item.title}, ${duration}${unwatched ? ", not watched" : ""}` : item.title
        }
      >
        <View style={styles.thumbnailFrame}>
          <Image
            // thumb_url is YouTube's own maxres/high still, filled in by the
            // metadata sync. The constructed URL is the fallback for rows
            // that predate it — hqdefault exists for every video.
            source={{ uri: item.thumb_url ?? youtubeThumbnailUrl(item.youtube_id) }}
            style={styles.thumbnail}
            resizeMode="cover"
          />

          {duration ? (
            <View style={styles.durationChip}>
              <Text style={styles.durationText}>{duration}</Text>
            </View>
          ) : null}

          {/* Only above the accidental-tap floor — see RESUME_MIN_SECONDS.
              Amber, because it marks state that is currently true. */}
          {fraction > 0 ? (
            <View style={styles.resumeTrack}>
              <View style={[styles.resumeFill, { width: `${Math.round(fraction * 100)}%` }]} />
            </View>
          ) : null}
        </View>

        <View style={styles.body}>
          <View style={styles.titleRow}>
            {/* Tally red, and this is the only thing in the section allowed
                to use it. */}
            {unwatched ? <View style={styles.tally} /> : null}
            <Text style={styles.title} numberOfLines={2}>
              {item.title}
            </Text>
          </View>

          <Text style={styles.meta}>
            {formatViewCount(item.view_count)} views
            {published ? <Text style={styles.metaSeparator}> / </Text> : null}
            {published}
          </Text>
        </View>
      </Pressable>

      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.lg,
  },
  pressable: {
    width: "100%",
  },
  pressed: {
    opacity: 0.7,
  },
  thumbnailFrame: {
    width: "100%",
    // 16:9, the only aspect a YouTube still is ever in.
    aspectRatio: 16 / 9,
    borderRadius: 6,
    overflow: "hidden",
    backgroundColor: videoColors.surface2,
  },
  thumbnail: {
    width: "100%",
    height: "100%",
  },
  durationChip: {
    position: "absolute",
    right: spacing.xs,
    bottom: spacing.xs,
    backgroundColor: "rgba(0,0,0,0.85)",
    borderRadius: 3,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  durationText: {
    ...videoTypography.timecode,
    // playerColors, not videoColors: this chip sits on the thumbnail, and
    // the page's dark ink would disappear into a dark frame.
    color: playerColors.ink,
  },
  resumeTrack: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  resumeFill: {
    height: "100%",
    // Also over the thumbnail, so amber rather than the page's coral.
    backgroundColor: playerColors.accent,
  },
  body: {
    paddingTop: spacing.sm,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  tally: {
    width: 6,
    height: 6,
    borderRadius: radii.full,
    backgroundColor: videoColors.tally,
    // Nudged down so the dot sits on the first line's optical centre rather
    // than its top edge.
    marginTop: 7,
  },
  title: {
    ...videoTypography.title,
    color: videoColors.ink,
    flex: 1,
  },
  meta: {
    ...videoTypography.meta,
    color: videoColors.inkMute,
    marginTop: 2,
  },
  metaSeparator: {
    color: videoColors.inkFaint,
  },
  actions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
});
