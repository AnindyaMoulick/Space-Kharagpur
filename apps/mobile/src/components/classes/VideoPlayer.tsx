import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import type { Chapter } from "@space-kharagpur/api";
import { spacing, playerColors, videoMotion, videoTypography } from "@space-kharagpur/ui";
import { POLL_MS, buildBridgeHtml } from "./player/bridgeHtml";
import { ChapterScrubber } from "./player/ChapterScrubber";
import { formatDuration } from "../../utils/videoFormat";

/** How far a double-tap seeks, per the spec. */
const SKIP_SECONDS = 10;
/** Long enough to tell a single tap from the first half of a double one. */
const SINGLE_TAP_DELAY_MS = 280;
/** Drag further than this and the player dismisses. */
const DISMISS_DISTANCE = 110;

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

/**
 * The Video section's player: YouTube's embed for playback, every control
 * drawn by the app.
 *
 * Why not YouTube's own chrome — the section's design rests on timecodes in
 * a mono face, amber for state that is true, and a seek bar split into the
 * video's chapters. None of that is possible inside an iframe someone else
 * draws.
 *
 * Everything here is light-on-dark (playerColors, not videoColors) even
 * though the screen around it is the app's peach canvas: these controls sit
 * over a video frame, and a video frame is not a page background.
 *
 * What that costs, and it is not small: on native there is no document and
 * no synchronous getCurrentTime(). Every control is an injectJavaScript
 * call and every reading is a postMessage coming back, so the scrubber runs
 * off a 250ms polling loop with interpolation between ticks (see
 * player/bridgeHtml.ts). Whether that holds on a mid-range Android is what
 * classes/video/bridge-test.tsx measures.
 *
 * **This has not been run against that prototype.** If the bridge turns out
 * to stutter, the fallback is one line in bridgeHtml.ts — `controls: 1` and
 * drop this surface — rather than a rewrite, which is why it is safe to
 * have built the surface first.
 *
 * Deliberately absent, and the reasons hold on native as much as they did
 * in the source spec: no volume slider (setVolume is ignored on iOS), no
 * quality selector (setPlaybackQuality has been a no-op since 2019), no
 * picture-in-picture (impossible for an iframe), no native fullscreen. A
 * residual YouTube watermark in some paused states cannot be removed
 * without violating YouTube's terms, and extracting raw stream URLs to
 * avoid it is permanently out of scope.
 *
 * See VideoPlayer.web.tsx for the web build — the IFrame API can be called
 * directly there, so it keeps the bare embed rather than sharing this.
 */
export function VideoPlayer({
  youtubeId,
  chapters,
  startAt = 0,
  onProgress,
  onDismiss,
}: {
  youtubeId: string;
  /** Resolved chapters — coalesce(chapters_manual, chapters_auto). */
  chapters: Chapter[];
  /** Seconds to resume from. */
  startAt?: number;
  /** Called on every bridge tick, for the resume store. */
  onProgress?: (position: number, duration: number) => void;
  /** Swipe-down dismiss. Omit to disable the gesture. */
  onDismiss?: () => void;
}) {
  const webviewRef = useRef<WebView>(null);
  const reducedMotion = useReducedMotion();

  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [positionText, setPositionText] = useState("0:00");
  const [currentSeconds, setCurrentSeconds] = useState(startAt);
  const [isMuted, setIsMuted] = useState(false);
  const [speedIndex, setSpeedIndex] = useState(2);
  const [captionsAvailable, setCaptionsAvailable] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [trackWidth, setTrackWidth] = useState(0);
  /** The player's own width, which is what splits the double-tap in half. */
  const [playerWidth, setPlayerWidth] = useState(0);

  /**
   * The scrubber's position, in seconds. A shared value rather than state
   * because it moves four times a second and the control surface must not
   * re-render at that rate.
   */
  const position = useSharedValue(startAt);
  const chromeOpacity = useSharedValue(1);
  const dismissY = useSharedValue(0);
  const rippleLeft = useSharedValue(0);
  const rippleRight = useSharedValue(0);

  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const html = useMemo(() => buildBridgeHtml(youtubeId, startAt), [youtubeId, startAt]);

  const send = useCallback((script: string) => {
    // The trailing `true;` is required — injectJavaScript warns when the
    // snippet's completion value isn't a primitive.
    webviewRef.current?.injectJavaScript(`${script}; true;`);
  }, []);

  // ---- Chrome ---------------------------------------------------------

  const showChrome = useCallback(() => {
    setChromeVisible(true);
    chromeOpacity.value = reducedMotion
      ? 1
      : withTiming(1, { duration: videoMotion.chromeMs });
  }, [chromeOpacity, reducedMotion]);

  const hideChrome = useCallback(() => {
    setChromeVisible(false);
    chromeOpacity.value = reducedMotion
      ? 0
      : withTiming(0, { duration: videoMotion.chromeMs });
  }, [chromeOpacity, reducedMotion]);

  /**
   * Any interaction wakes the chrome and restarts its countdown. It only
   * auto-hides while something is playing — chrome that vanishes off a
   * paused video leaves a still frame with no way back to the controls
   * except a tap that looks like it does nothing.
   */
  const wakeChrome = useCallback(() => {
    showChrome();
    if (hideTimer.current) clearTimeout(hideTimer.current);
    if (isPlaying && !isScrubbing) {
      hideTimer.current = setTimeout(hideChrome, videoMotion.chromeIdleMs);
    }
  }, [showChrome, hideChrome, isPlaying, isScrubbing]);

  useEffect(() => {
    wakeChrome();
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [wakeChrome]);

  // ---- Bridge ---------------------------------------------------------

  const handleMessage = (event: WebViewMessageEvent) => {
    let payload: { type?: string; [key: string]: unknown };
    try {
      payload = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }

    switch (payload.type) {
      case "ready": {
        setIsReady(true);
        setDuration(Number(payload.duration ?? 0));
        return;
      }
      case "options": {
        setCaptionsAvailable(payload.captions === true);
        return;
      }
      case "state": {
        // 1 = playing, 2 = paused, 0 = ended, per YT.PlayerState.
        const state = Number(payload.state);
        setIsPlaying(state === 1);
        if (state !== 1) showChrome();
        return;
      }
      case "tick": {
        const t = Number(payload.t ?? 0);
        setBuffered(Number(payload.buffered ?? 0));
        setCurrentSeconds(t);
        setPositionText(formatDuration(t) ?? "0:00");
        onProgress?.(t, duration);
        // Interpolated to the *next* expected reading rather than snapped
        // to this one: snapping every 250ms is the visible stutter the
        // whole polling design has to avoid.
        if (!isScrubbing) {
          position.value = reducedMotion
            ? t
            : withTiming(t, { duration: POLL_MS, easing: Easing.linear });
        }
        return;
      }
      default:
        return;
    }
  };

  // ---- Controls -------------------------------------------------------

  const togglePlay = useCallback(() => {
    send(isPlaying ? "player.pauseVideo()" : "player.playVideo()");
    wakeChrome();
  }, [isPlaying, send, wakeChrome]);

  const seekTo = useCallback(
    (seconds: number) => {
      const clamped = Math.min(Math.max(seconds, 0), duration || seconds);
      send(`player.seekTo(${clamped}, true)`);
      position.value = clamped;
      setCurrentSeconds(clamped);
      setPositionText(formatDuration(clamped) ?? "0:00");
      wakeChrome();
    },
    [duration, position, send, wakeChrome],
  );

  const skip = useCallback(
    (delta: number) => {
      seekTo(currentSeconds + delta);
    },
    [currentSeconds, seekTo],
  );

  const cycleSpeed = () => {
    const next = (speedIndex + 1) % SPEEDS.length;
    setSpeedIndex(next);
    send(`player.setPlaybackRate(${SPEEDS[next]})`);
    wakeChrome();
  };

  const toggleMute = () => {
    send(isMuted ? "player.unMute()" : "player.mute()");
    setIsMuted((muted) => !muted);
    wakeChrome();
  };

  const toggleCaptions = () => {
    send(captionsOn ? "player.unloadModule('captions')" : "player.loadModule('captions')");
    setCaptionsOn((on) => !on);
    wakeChrome();
  };

  // ---- Gestures -------------------------------------------------------

  const flashRipple = (side: "left" | "right") => {
    const target = side === "left" ? rippleLeft : rippleRight;
    if (reducedMotion) return;
    target.value = 1;
    target.value = withTiming(0, { duration: 420 });
  };

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((event, success) => {
      if (!success) return;
      const isLeft = event.x < playerWidth / 2;
      runOnJS(flashRipple)(isLeft ? "left" : "right");
      runOnJS(skip)(isLeft ? -SKIP_SECONDS : SKIP_SECONDS);
    });

  const singleTap = Gesture.Tap()
    .numberOfTaps(1)
    // Waits out the second tap, so a double-tap seek never also toggles
    // the chrome on its way past.
    .maxDelay(SINGLE_TAP_DELAY_MS)
    .onEnd((_event, success) => {
      if (!success) return;
      runOnJS(chromeVisible ? hideChrome : wakeChrome)();
    });

  const dismissPan = Gesture.Pan()
    // Off while the scrubber is being dragged: a scrub that wanders a few
    // pixels downwards must not throw the player away mid-seek.
    .enabled(Boolean(onDismiss) && !isScrubbing)
    .activeOffsetY(12)
    .failOffsetX([-20, 20])
    .onUpdate((event) => {
      dismissY.value = Math.max(0, event.translationY);
    })
    .onEnd(() => {
      if (dismissY.value > DISMISS_DISTANCE && onDismiss) {
        runOnJS(onDismiss)();
        return;
      }
      dismissY.value = withTiming(0, {
        duration: videoMotion.dismissMs,
        easing: Easing.bezier(...videoMotion.dismissBezier),
      });
    });

  const gesture = Gesture.Race(dismissPan, Gesture.Exclusive(doubleTap, singleTap));

  // ---- Styles ---------------------------------------------------------

  const containerStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: dismissY.value }],
    // Follows the finger and fades as it goes, so a half-drag reads as
    // "this is on its way out" rather than as a stuck screen.
    opacity: 1 - Math.min(dismissY.value / (DISMISS_DISTANCE * 2), 0.6),
  }));

  const chromeStyle = useAnimatedStyle(() => ({ opacity: chromeOpacity.value }));
  const rippleLeftStyle = useAnimatedStyle(() => ({ opacity: rippleLeft.value * 0.25 }));
  const rippleRightStyle = useAnimatedStyle(() => ({ opacity: rippleRight.value * 0.25 }));

  const currentChapter = useMemo(() => {
    if (chapters.length === 0) return null;
    let found: Chapter | null = null;
    for (const chapter of chapters) {
      if (chapter.t <= currentSeconds) found = chapter;
      else break;
    }
    return found;
  }, [chapters, currentSeconds]);

  return (
    <Animated.View
      style={[styles.container, containerStyle]}
      onLayout={(event: LayoutChangeEvent) => setPlayerWidth(event.nativeEvent.layout.width)}
    >
      <WebView
        ref={webviewRef}
        source={{ html, baseUrl: "https://www.youtube.com" }}
        onMessage={handleMessage}
        style={styles.webview}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        // Every gesture belongs to the surface above; the page itself
        // should never scroll or bounce under a drag.
        bounces={false}
      />

      <GestureDetector gesture={gesture}>
        <View style={StyleSheet.absoluteFill}>
          <Animated.View style={[styles.ripple, styles.rippleLeft, rippleLeftStyle]} />
          <Animated.View style={[styles.ripple, styles.rippleRight, rippleRightStyle]} />

          <Animated.View style={[styles.chrome, chromeStyle]} pointerEvents={chromeVisible ? "auto" : "none"}>
            <View style={styles.topRow}>
              {currentChapter ? (
                <Text style={styles.chapterLabel} numberOfLines={1}>
                  {currentChapter.label}
                </Text>
              ) : null}
            </View>

            <View style={styles.centerRow}>
              <ControlButton label="−10" onPress={() => skip(-SKIP_SECONDS)} accessibilityLabel="Back 10 seconds" />
              <ControlButton
                label={isPlaying ? "❚❚" : "▶"}
                onPress={togglePlay}
                accessibilityLabel={isPlaying ? "Pause" : "Play"}
                large
              />
              <ControlButton label="+10" onPress={() => skip(SKIP_SECONDS)} accessibilityLabel="Forward 10 seconds" />
            </View>

            <View style={styles.bottom}>
              <View style={styles.timeRow}>
                <Text style={styles.timecode}>{positionText}</Text>
                <Text style={styles.timecodeMuted}>{formatDuration(duration) ?? "—:—"}</Text>
              </View>

              <View onLayout={(event: LayoutChangeEvent) => setTrackWidth(event.nativeEvent.layout.width)}>
                {trackWidth > 0 ? (
                  <ChapterScrubber
                    position={position}
                    duration={duration}
                    buffered={buffered}
                    chapters={chapters}
                    width={trackWidth}
                    onSeek={seekTo}
                    onScrubStateChange={setIsScrubbing}
                    reducedMotion={reducedMotion}
                  />
                ) : (
                  <View style={styles.trackPlaceholder} />
                )}
              </View>

              <View style={styles.utilityRow}>
                <ControlButton
                  label={`${SPEEDS[speedIndex]}×`}
                  onPress={cycleSpeed}
                  accessibilityLabel={`Playback speed, currently ${SPEEDS[speedIndex]} times`}
                  active={SPEEDS[speedIndex] !== 1}
                />
                <ControlButton
                  label={isMuted ? "MUTED" : "SOUND"}
                  onPress={toggleMute}
                  accessibilityLabel={isMuted ? "Unmute" : "Mute"}
                  active={isMuted}
                />
                {/* Feature-detected: a video with no caption track gets no
                    button at all, rather than one that does nothing. */}
                {captionsAvailable ? (
                  <ControlButton
                    label="CC"
                    onPress={toggleCaptions}
                    accessibilityLabel={captionsOn ? "Turn captions off" : "Turn captions on"}
                    active={captionsOn}
                  />
                ) : null}
              </View>
            </View>
          </Animated.View>

          {!isReady ? (
            <View style={styles.loading} pointerEvents="none">
              <Text style={styles.loadingText}>LOADING</Text>
            </View>
          ) : null}
        </View>
      </GestureDetector>
    </Animated.View>
  );
}

function ControlButton({
  label,
  onPress,
  accessibilityLabel,
  large = false,
  active = false,
}: {
  label: string;
  onPress: () => void;
  accessibilityLabel: string;
  large?: boolean;
  active?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      // 44 minimum on every one of them, per the section's floor.
      style={({ pressed }) => [
        styles.control,
        large && styles.controlLarge,
        pressed && styles.controlPressed,
      ]}
    >
      <Text style={[styles.controlText, large && styles.controlTextLarge, active && styles.controlTextActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    aspectRatio: 16 / 9,
    backgroundColor: "#000",
  },
  webview: {
    flex: 1,
    backgroundColor: "#000",
  },
  chrome: {
    // Spelled out rather than spread from StyleSheet.absoluteFill, which is
    // a registered style id (a number) — spreading it yields nothing.
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "space-between",
    // Just enough scrim that light controls hold up over a bright frame.
    backgroundColor: playerColors.scrim,
  },
  topRow: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  chapterLabel: {
    ...videoTypography.label,
    color: playerColors.accent,
  },
  centerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xl,
  },
  bottom: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xs,
  },
  timeRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  timecode: {
    ...videoTypography.timecode,
    color: playerColors.accent,
  },
  timecodeMuted: {
    ...videoTypography.timecode,
    color: playerColors.inkMute,
  },
  trackPlaceholder: {
    height: 44,
  },
  utilityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  control: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
  },
  controlLarge: {
    minWidth: 64,
    minHeight: 64,
  },
  controlPressed: {
    // The spec's 0.9 press scale, expressed as opacity — a transform here
    // would fight the dismiss transform on the parent.
    opacity: 0.6,
  },
  controlText: {
    ...videoTypography.label,
    color: playerColors.ink,
  },
  controlTextLarge: {
    fontSize: 22,
    letterSpacing: 0,
  },
  controlTextActive: {
    color: playerColors.accent,
  },
  ripple: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: "45%",
    backgroundColor: playerColors.ink,
  },
  rippleLeft: {
    left: 0,
    borderTopRightRadius: 999,
    borderBottomRightRadius: 999,
  },
  rippleRight: {
    right: 0,
    borderTopLeftRadius: 999,
    borderBottomLeftRadius: 999,
  },
  loading: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    ...videoTypography.eyebrow,
    color: playerColors.inkMute,
  },
});
