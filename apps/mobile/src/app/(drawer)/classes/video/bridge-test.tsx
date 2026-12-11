import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { radii, spacing, videoColors, videoTypography } from "@space-kharagpur/ui";

/**
 * THROWAWAY. Delete this route once the custom player ships (or once the
 * phase is rescoped) — it exists to answer exactly one question, and it is
 * work order item 7 of docs/video-reader-plan.md:
 *
 *   Does 250ms position polling over the react-native-webview bridge hold
 *   up on a real mid-range Android, without stutter?
 *
 * The custom player's scrubber is driven by that loop. On native there is
 * no document and no synchronous getCurrentTime(): every reading is a
 * postMessage round trip. If the round trip is slow or jittery, a scrubber
 * built on it visibly stutters — and the design spec is right that a custom
 * control surface either reads as deliberate or reads as broken.
 *
 * Better to learn that here, against one hardcoded video and no control
 * surface at all, than after the gesture layer has been built on top.
 *
 * How to read the numbers on screen:
 *
 *   * **tick gap** — ms between consecutive readings arriving. Should sit
 *     near 250. A p95 much above ~320 means the bridge, not the loop, is
 *     setting the pace.
 *   * **worst gap** — the single longest stall. One 900ms stall is a
 *     visible freeze of the scrubber thumb.
 *   * **drift** — position reported vs. wall clock since play started. It
 *     should stay near zero; growing drift means readings are queueing.
 *
 * Verdict, per the plan: if the gaps hold near 250 with a p95 under ~320
 * and no repeated stalls, item 8 proceeds as specified. If they don't, the
 * player is rescoped before any of it is built — the fallback being
 * YouTube's own controls (controls=1) with the app's chrome around them.
 */

// Any public video; nothing about this is specific to the channel.
const TEST_VIDEO_ID = "aqz-KE-bpKQ";

const POLL_MS = 250;
/** Enough samples to see a pattern rather than one unlucky frame. */
const SAMPLE_WINDOW = 200;

/**
 * The page loaded into the WebView: an IFrame Player API embed, plus the
 * polling loop itself. Running the loop *inside* the page rather than
 * calling injectJavaScript on a native timer is deliberate — it measures
 * the one direction that matters (readings coming back) without adding a
 * second timer's jitter to the measurement.
 */
const PLAYER_HTML = `<!doctype html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
    <style>
      html, body { margin: 0; background: #000; height: 100%; overflow: hidden; }
      #player { width: 100%; height: 100%; }
    </style>
  </head>
  <body>
    <div id="player"></div>
    <script>
      var post = function (payload) {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      };

      var tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      document.body.appendChild(tag);

      var player = null;
      var timer = null;

      function startPolling() {
        if (timer) return;
        timer = setInterval(function () {
          if (!player || !player.getCurrentTime) return;
          post({
            type: 'tick',
            t: player.getCurrentTime(),
            buffered: player.getVideoLoadedFraction ? player.getVideoLoadedFraction() : 0,
            sentAt: Date.now()
          });
        }, ${POLL_MS});
      }

      window.onYouTubeIframeAPIReady = function () {
        player = new YT.Player('player', {
          videoId: '${TEST_VIDEO_ID}',
          playerVars: {
            controls: 0, playsinline: 1, disablekb: 1, rel: 0,
            iv_load_policy: 3, fs: 0
          },
          events: {
            onReady: function () {
              post({ type: 'ready', duration: player.getDuration() });
              startPolling();
            },
            onStateChange: function (event) {
              post({ type: 'state', state: event.data });
            },
            onError: function (event) {
              post({ type: 'error', code: event.data });
            }
          }
        });
      };
    </script>
  </body>
</html>`;

interface Stats {
  ticks: number;
  lastGap: number;
  meanGap: number;
  p95Gap: number;
  worstGap: number;
  position: number;
  drift: number;
}

export default function BridgePrototypeScreen() {
  const webviewRef = useRef<WebView>(null);
  const lastTickAt = useRef<number | null>(null);
  const gaps = useRef<number[]>([]);
  const playStartedAt = useRef<number | null>(null);
  const playStartedPosition = useRef(0);

  const [stats, setStats] = useState<Stats | null>(null);
  const [status, setStatus] = useState("loading the embed…");

  const send = (script: string) => {
    // The trailing `true;` is required: injectJavaScript warns when the
    // injected snippet's completion value isn't a primitive.
    webviewRef.current?.injectJavaScript(`${script}; true;`);
  };

  const handleMessage = (event: WebViewMessageEvent) => {
    let payload: { type: string; [key: string]: unknown };
    try {
      payload = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }

    if (payload.type === "ready") {
      setStatus(`ready · ${Math.round(Number(payload.duration ?? 0))}s long`);
      return;
    }

    if (payload.type === "state") {
      // 1 = playing, per the IFrame API's YT.PlayerState.
      const state = Number(payload.state);
      setStatus(`state ${state}`);
      if (state === 1 && playStartedAt.current === null) {
        playStartedAt.current = Date.now();
      }
      if (state !== 1) {
        playStartedAt.current = null;
      }
      return;
    }

    if (payload.type === "error") {
      setStatus(`error ${payload.code}`);
      return;
    }

    if (payload.type !== "tick") return;

    const now = Date.now();
    const position = Number(payload.t ?? 0);

    if (playStartedAt.current !== null && playStartedPosition.current === 0) {
      playStartedPosition.current = position;
    }

    if (lastTickAt.current !== null) {
      const gap = now - lastTickAt.current;
      gaps.current = [...gaps.current, gap].slice(-SAMPLE_WINDOW);

      const sorted = [...gaps.current].sort((a, b) => a - b);
      const mean = sorted.reduce((total, value) => total + value, 0) / sorted.length;
      const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];

      const wallSeconds =
        playStartedAt.current === null ? 0 : (now - playStartedAt.current) / 1000;
      const playedSeconds = position - playStartedPosition.current;

      setStats({
        ticks: gaps.current.length,
        lastGap: gap,
        meanGap: Math.round(mean),
        p95Gap: Math.round(p95),
        worstGap: Math.max(...gaps.current),
        position,
        drift: wallSeconds === 0 ? 0 : playedSeconds - wallSeconds,
      });
    }

    lastTickAt.current = now;
  };

  const reset = () => {
    gaps.current = [];
    lastTickAt.current = null;
    playStartedAt.current = null;
    playStartedPosition.current = 0;
    setStats(null);
  };

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: "BRIDGE TEST" }} />

      <View style={styles.playerFrame}>
        <WebView
          ref={webviewRef}
          source={{ html: PLAYER_HTML, baseUrl: "https://www.youtube.com" }}
          onMessage={handleMessage}
          style={styles.webview}
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          javaScriptEnabled
          domStorageEnabled
          // The chrome is what is being tested against, so none of the
          // embed's own is wanted here.
          scrollEnabled={false}
        />
      </View>

      <View style={styles.readout}>
        <Text style={styles.status}>{status}</Text>
        <Row label="TICKS" value={stats ? String(stats.ticks) : "—"} />
        <Row label="LAST GAP" value={stats ? `${stats.lastGap} ms` : "—"} />
        <Row label="MEAN GAP" value={stats ? `${stats.meanGap} ms` : "—"} />
        <Row
          label="P95 GAP"
          value={stats ? `${stats.p95Gap} ms` : "—"}
          // The number the decision turns on.
          highlight={stats ? stats.p95Gap > 320 : false}
        />
        <Row
          label="WORST GAP"
          value={stats ? `${stats.worstGap} ms` : "—"}
          highlight={stats ? stats.worstGap > 600 : false}
        />
        <Row label="POSITION" value={stats ? `${stats.position.toFixed(2)} s` : "—"} />
        <Row
          label="DRIFT"
          value={stats ? `${stats.drift.toFixed(2)} s` : "—"}
          highlight={stats ? Math.abs(stats.drift) > 1 : false}
        />
      </View>

      <View style={styles.controls}>
        <Control label="PLAY" onPress={() => send("player.playVideo()")} />
        <Control label="PAUSE" onPress={() => send("player.pauseVideo()")} />
        <Control
          label="−10"
          onPress={() => send("player.seekTo(player.getCurrentTime() - 10, true)")}
        />
        <Control
          label="+10"
          onPress={() => send("player.seekTo(player.getCurrentTime() + 10, true)")}
        />
        <Control label="RESET" onPress={reset} />
      </View>
    </View>
  );
}

function Row({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, highlight && styles.rowValueBad]}>{value}</Text>
    </View>
  );
}

function Control({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.control, pressed && styles.controlPressed]}
      accessibilityRole="button"
    >
      <Text style={styles.controlText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: videoColors.bg,
  },
  playerFrame: {
    width: "100%",
    aspectRatio: 16 / 9,
    backgroundColor: "#000",
  },
  webview: {
    flex: 1,
    backgroundColor: "#000",
  },
  readout: {
    padding: spacing.lg,
    gap: spacing.xs,
  },
  status: {
    ...videoTypography.label,
    color: videoColors.accent,
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: videoColors.hairline,
    paddingVertical: spacing.xs,
  },
  rowLabel: {
    ...videoTypography.label,
    color: videoColors.inkMute,
  },
  rowValue: {
    ...videoTypography.timecode,
    fontSize: 13,
    color: videoColors.ink,
  },
  rowValueBad: {
    color: videoColors.danger,
  },
  controls: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  control: {
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: videoColors.hairline,
    backgroundColor: videoColors.surface,
    paddingHorizontal: spacing.md,
    minWidth: 60,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  controlPressed: {
    backgroundColor: videoColors.surface2,
  },
  controlText: {
    ...videoTypography.label,
    color: videoColors.ink,
  },
});
