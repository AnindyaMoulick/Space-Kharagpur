import { StyleSheet } from "react-native";
import { WebView } from "react-native-webview";

/**
 * Streams a YouTube video in-app via its standard embed player, loaded
 * inside a WebView — nothing is downloaded to device storage. It's the
 * same iframe-based playback youtube.com's own embed uses, just hosted in
 * an in-app WebView instead of the system browser, so tapping a class
 * never leaves the app.
 *
 * Sizing is the caller's job — this just fills whatever box it's placed
 * in (see classes/[classId].tsx, which sizes that box to fit the viewport
 * for its half/full screen toggle).
 *
 * See YoutubePlayer.web.tsx for the web build — Metro resolves that file
 * automatically for web (a WebView isn't available there; a plain <iframe>
 * does the same job natively on that platform).
 */
export function YoutubePlayer({ youtubeId }: { youtubeId: string }) {
  return (
    <WebView
      source={{ uri: `https://www.youtube-nocookie.com/embed/${youtubeId}?playsinline=1` }}
      style={styles.fill}
      allowsInlineMediaPlayback
      allowsFullscreenVideo
      mediaPlaybackRequiresUserAction={false}
      javaScriptEnabled
      domStorageEnabled
    />
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    backgroundColor: "#000",
  },
});
