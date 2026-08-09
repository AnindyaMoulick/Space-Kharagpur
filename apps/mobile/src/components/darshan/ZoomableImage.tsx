import { StyleSheet } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import type { Darshan } from "@space-kharagpur/api";
import { DarshanImage } from "./DarshanImage";

const DOUBLE_TAP_ZOOM = 2.5;
const DISMISS_THRESHOLD = 120;
const DISMISS_VELOCITY = 800;

/**
 * Pinch-to-zoom + double-tap zoom + swipe-down-to-dismiss for one darshan
 * in the full-screen viewer. Swipe left/right *between* darshans is the
 * containing screen's job (a paging FlatList — see (drawer)/darshan/[id].tsx)
 * since it has to know the current result set; this component only owns
 * gestures on a single image.
 *
 * Pan only dismisses while unzoomed (scale === 1) — once zoomed in, the
 * same drag pans around the enlarged image instead, which is what every
 * photo viewer does and what a devotee zoomed into a Deity's face would
 * expect a downward drag to do.
 */
export function ZoomableImage({
  darshan,
  onDismiss,
  onSingleTap,
}: {
  darshan: Darshan;
  onDismiss: () => void;
  /** Toggles the date/slot/caption overlay — the viewer screen owns that state, this just reports the tap. */
  onSingleTap?: () => void;
}) {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);
  const dismissY = useSharedValue(0);

  const resetZoom = () => {
    "worklet";
    scale.value = withTiming(1);
    savedScale.value = 1;
    translateX.value = withTiming(0);
    translateY.value = withTiming(0);
    savedTranslateX.value = 0;
    savedTranslateY.value = 0;
  };

  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      scale.value = Math.max(1, savedScale.value * e.scale);
    })
    .onEnd(() => {
      savedScale.value = scale.value;
      if (scale.value < 1.02) resetZoom();
    });

  const pan = Gesture.Pan()
    .onUpdate((e) => {
      if (scale.value > 1) {
        translateX.value = savedTranslateX.value + e.translationX;
        translateY.value = savedTranslateY.value + e.translationY;
      } else if (e.translationY > 0) {
        dismissY.value = e.translationY;
      }
    })
    .onEnd((e) => {
      if (scale.value > 1) {
        savedTranslateX.value = translateX.value;
        savedTranslateY.value = translateY.value;
        return;
      }
      if (dismissY.value > DISMISS_THRESHOLD || e.velocityY > DISMISS_VELOCITY) {
        runOnJS(onDismiss)();
      } else {
        dismissY.value = withTiming(0);
      }
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (scale.value > 1) {
        resetZoom();
      } else {
        scale.value = withTiming(DOUBLE_TAP_ZOOM);
        savedScale.value = DOUBLE_TAP_ZOOM;
      }
    });

  // Waits for doubleTap to fail before activating — the standard RNGH
  // pattern for telling a single tap apart from the first half of a double
  // tap, so tapping once to toggle the overlay doesn't also fire on every
  // double-tap-to-zoom.
  const singleTap = Gesture.Tap()
    .numberOfTaps(1)
    .requireExternalGestureToFail(doubleTap)
    .onEnd(() => {
      if (onSingleTap) runOnJS(onSingleTap)();
    });

  // Exclusive, not Simultaneous, for the tap gestures vs. pinch/pan — a
  // zoom-via-double-tap and a pinch/pan starting at the same instant would
  // otherwise fight.
  const gesture = Gesture.Exclusive(doubleTap, singleTap, Gesture.Simultaneous(pinch, pan));

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value + dismissY.value },
      { scale: scale.value },
    ],
    opacity: 1 - Math.min(dismissY.value / 400, 0.6),
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[StyleSheet.absoluteFill, animatedStyle]}>
        <DarshanImage darshan={darshan} style={StyleSheet.absoluteFill} contentFit="contain" />
      </Animated.View>
    </GestureDetector>
  );
}
