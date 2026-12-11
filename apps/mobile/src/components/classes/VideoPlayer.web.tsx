import type { CSSProperties } from "react";
import type { Chapter } from "@space-kharagpur/api";

// A plain DOM element, not an RN component — needs a real CSSProperties
// object, not one run through react-native's StyleSheet.create.
const frameStyle: CSSProperties = {
  position: "relative",
  width: "100%",
  aspectRatio: "16 / 9",
  backgroundColor: "#000",
};

const iframeStyle: CSSProperties = {
  width: "100%",
  height: "100%",
  border: 0,
  backgroundColor: "#000",
};

/**
 * Web counterpart to VideoPlayer.tsx — Metro picks this file automatically
 * when bundling for web, since react-native-webview has no web target.
 *
 * **Web keeps YouTube's own controls, deliberately.** The native player's
 * whole cost is the WebView bridge: no document, no synchronous
 * getCurrentTime, every control a round trip. On web none of that applies —
 * the IFrame API can be called directly against a real iframe in the same
 * document, which is a *different implementation* rather than a shared one.
 * Building it twice to make one screen match is not worth it while the
 * native app is where the classes are actually watched.
 *
 * If web ever becomes a real surface for this, the way in is the IFrame API
 * on this iframe plus the same control components — not this file growing a
 * postMessage protocol it doesn't need.
 *
 * The props it ignores are kept so callers don't have to branch on platform.
 */
export function VideoPlayer({
  youtubeId,
  startAt = 0,
}: {
  youtubeId: string;
  chapters: Chapter[];
  startAt?: number;
  onProgress?: (position: number, duration: number) => void;
  onDismiss?: () => void;
}) {
  const start = Math.max(0, Math.floor(startAt));
  return (
    <div style={frameStyle}>
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${youtubeId}?start=${start}&rel=0&iv_load_policy=3`}
        title="YouTube video player"
        style={iframeStyle}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
      />
    </div>
  );
}
