import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { playerColors } from "@space-kharagpur/ui";
import type { Chapter } from "@space-kharagpur/api";

const TRACK_HEIGHT = 3;
const TRACK_HEIGHT_ACTIVE = 6;
const THUMB_SIZE = 10;
const THUMB_SIZE_ACTIVE = 14;
/** Gap between chapter segments. Small enough to read as one bar, wide enough to count. */
const SEGMENT_GAP = 2;

/**
 * The seek bar, divided into its chapters.
 *
 * This is the signature element of the whole section and the one place
 * boldness is spent: the bar is physically split into one segment per
 * chapter, each filling independently, so the shape of a two-hour lecture —
 * where the reading ends and the questions start — is visible without a tap.
 * A video with no chapters falls back to a single segment, which is an
 * ordinary seek bar and looks like one.
 *
 * The fill is driven from a shared value rather than React state: the
 * position ticks four times a second, and re-rendering the whole control
 * surface at that rate is exactly the stutter this design cannot afford.
 */
export function ChapterScrubber({
  position,
  duration,
  buffered,
  chapters,
  width,
  onSeek,
  onScrubStateChange,
  reducedMotion,
}: {
  /** Seconds, interpolated between bridge ticks. */
  position: SharedValue<number>;
  duration: number;
  /** 0-1, how much YouTube has downloaded. */
  buffered: number;
  chapters: Chapter[];
  /** Track width in points; the parent measures it. */
  width: number;
  onSeek: (seconds: number) => void;
  onScrubStateChange: (scrubbing: boolean) => void;
  reducedMotion: boolean;
}) {
  const isScrubbing = useSharedValue(0);
  /** Non-null only while dragging: the position the finger is asking for. */
  const dragPosition = useSharedValue(-1);

  // One segment per chapter, sized by how long that chapter runs. A video
  // with no chapters is a single full-width segment.
  const segments = useMemo(() => {
    if (duration <= 0) return [{ start: 0, end: 1 }];
    if (chapters.length === 0) return [{ start: 0, end: duration }];
    return chapters.map((chapter, index) => ({
      start: chapter.t,
      end: index + 1 < chapters.length ? chapters[index + 1].t : duration,
    }));
  }, [chapters, duration]);

  const seekFromX = (x: number) => {
    "worklet";
    const clamped = Math.min(Math.max(x, 0), width);
    return duration > 0 ? (clamped / width) * duration : 0;
  };

  const pan = Gesture.Pan()
    .minDistance(0)
    .onBegin((event) => {
      isScrubbing.value = 1;
      dragPosition.value = seekFromX(event.x);
      runOnJS(onScrubStateChange)(true);
    })
    .onUpdate((event) => {
      dragPosition.value = seekFromX(event.x);
    })
    .onEnd((event) => {
      const seconds = seekFromX(event.x);
      runOnJS(onSeek)(seconds);
      runOnJS(onScrubStateChange)(false);
      isScrubbing.value = 0;
      dragPosition.value = -1;
    });

  const trackStyle = useAnimatedStyle(() => ({
    height: reducedMotion
      ? TRACK_HEIGHT
      : withTiming(isScrubbing.value ? TRACK_HEIGHT_ACTIVE : TRACK_HEIGHT, { duration: 120 }),
  }));

  const thumbStyle = useAnimatedStyle(() => {
    const shown = dragPosition.value >= 0 ? dragPosition.value : position.value;
    const fraction = duration > 0 ? Math.min(Math.max(shown / duration, 0), 1) : 0;
    const size = reducedMotion
      ? THUMB_SIZE
      : withTiming(isScrubbing.value ? THUMB_SIZE_ACTIVE : THUMB_SIZE, { duration: 120 });
    return {
      width: size,
      height: size,
      borderRadius: THUMB_SIZE_ACTIVE,
      transform: [{ translateX: fraction * width - THUMB_SIZE_ACTIVE / 2 }],
    };
  });

  return (
    <GestureDetector gesture={pan}>
      {/* Padded well past the bar itself: a 3px-tall target is unusable,
          and the 44pt floor applies to this more than to any button. */}
      <View style={styles.hitArea}>
        <Animated.View style={[styles.track, trackStyle]}>
          {segments.map((segment, index) => {
            const segmentWidth =
              duration > 0 ? ((segment.end - segment.start) / duration) * width : width;
            return (
              <Segment
                key={index}
                position={position}
                dragPosition={dragPosition}
                start={segment.start}
                end={segment.end}
                buffered={buffered}
                duration={duration}
                width={Math.max(0, segmentWidth - (index === segments.length - 1 ? 0 : SEGMENT_GAP))}
                isLast={index === segments.length - 1}
              />
            );
          })}
        </Animated.View>
        <Animated.View style={[styles.thumb, thumbStyle]} />
      </View>
    </GestureDetector>
  );
}

/**
 * One chapter's slice of the bar. Each fills on its own, so playback
 * visibly moves through a chapter and then starts the next — which is the
 * whole reason for splitting the bar rather than drawing tick marks on it.
 */
function Segment({
  position,
  dragPosition,
  start,
  end,
  duration,
  buffered,
  width,
  isLast,
}: {
  position: SharedValue<number>;
  dragPosition: SharedValue<number>;
  start: number;
  end: number;
  duration: number;
  buffered: number;
  width: number;
  isLast: boolean;
}) {
  const fillStyle = useAnimatedStyle(() => {
    const shown = dragPosition.value >= 0 ? dragPosition.value : position.value;
    const span = end - start;
    const fraction = span > 0 ? Math.min(Math.max((shown - start) / span, 0), 1) : 0;
    return { width: `${fraction * 100}%` };
  });

  // Buffered is a single fraction of the whole video, so each segment shows
  // only its own share of it.
  const bufferedSeconds = buffered * duration;
  const span = end - start;
  const bufferedFraction =
    span > 0 ? Math.min(Math.max((bufferedSeconds - start) / span, 0), 1) : 0;

  return (
    <View style={[styles.segment, { width, marginRight: isLast ? 0 : SEGMENT_GAP }]}>
      <View style={[styles.buffered, { width: `${bufferedFraction * 100}%` }]} />
      <Animated.View style={[styles.fill, fillStyle]} />
    </View>
  );
}

const styles = StyleSheet.create({
  hitArea: {
    height: 44,
    justifyContent: "center",
  },
  track: {
    flexDirection: "row",
    width: "100%",
    alignItems: "stretch",
  },
  segment: {
    height: "100%",
    backgroundColor: playerColors.track,
    borderRadius: 1,
    overflow: "hidden",
  },
  buffered: {
    // Spelled out rather than spread from StyleSheet.absoluteFill, which is
    // a registered style id (a number) — spreading it yields nothing.
    position: "absolute",
    top: 0,
    left: 0,
    bottom: 0,
    backgroundColor: playerColors.trackBuffered,
  },
  fill: {
    height: "100%",
    // Amber: progress is state that is currently true.
    backgroundColor: playerColors.accent,
  },
  thumb: {
    position: "absolute",
    backgroundColor: playerColors.accent,
  },
});
