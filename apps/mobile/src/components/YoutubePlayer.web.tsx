import type { CSSProperties } from "react";

// A plain DOM element, not an RN component — needs a real CSSProperties
// object, not one run through react-native's StyleSheet.create (that's
// compiled for RN/RNW's own components' style resolution and isn't
// guaranteed to come out as a plain object an actual <iframe> can use).
const iframeStyle: CSSProperties = {
  width: "100%",
  height: "100%",
  border: 0,
  backgroundColor: "#000",
};

/**
 * Web counterpart to YoutubePlayer.tsx — Metro picks this file automatically
 * when bundling for web (the `.web.tsx` suffix), since react-native-webview
 * has no web target. A plain <iframe> with the standard YouTube embed URL
 * does the same job here: it streams from YouTube, nothing gets downloaded
 * to the browser's disk.
 *
 * Sizing is the caller's job — this just fills whatever box it's placed in
 * (its parent needs a definite width/height; see classes/[classId].tsx).
 */
export function YoutubePlayer({ youtubeId }: { youtubeId: string }) {
  return (
    <iframe
      src={`https://www.youtube-nocookie.com/embed/${youtubeId}`}
      title="YouTube video player"
      style={iframeStyle}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      allowFullScreen
    />
  );
}
