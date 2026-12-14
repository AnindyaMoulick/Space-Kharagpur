import { StyleSheet } from "react-native";
import { WebView } from "react-native-webview";

/**
 * YouTube's own embed player in a WebView.
 *
 * YouTube refuses to play embeds that arrive without an HTTP referrer
 * ("Error 153"). A WebView loading the embed URL directly sends none, so the
 * iframe is wrapped in a tiny page served from APP_ORIGIN (YouTube's advice
 * for apps: an https origin made from the app id). The iframe then carries
 * that page as its Referer, and `origin=` matches it.
 *
 * Fullscreen: YouTube's fullscreen button opens the WebView's native
 * fullscreen, which on Android unlocks rotation (react-native-webview) and
 * on iOS uses the system player, so turning the phone gives landscape.
 *
 * See EmbedPlayer.web.tsx for the web build.
 */
const APP_ORIGIN = "https://org.spacekharagpur.app";

function embedHtml(videoId: string): string {
  const src = `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0&playsinline=1&origin=${encodeURIComponent(APP_ORIGIN)}`;
  return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<style>html,body{margin:0;padding:0;height:100%;background:#000;overflow:hidden}iframe{position:absolute;top:0;left:0;width:100%;height:100%;border:0}</style>
</head><body><iframe src="${src}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen; web-share" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></body></html>`;
}

export function EmbedPlayer({ videoId }: { videoId: string }) {
  return (
    <WebView
      source={{ html: embedHtml(videoId), baseUrl: APP_ORIGIN }}
      style={styles.fill}
      javaScriptEnabled
      domStorageEnabled
      allowsFullscreenVideo
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      // Links inside the player ("Watch on YouTube") open outside the app
      // rather than replacing the player.
      setSupportMultipleWindows={false}
      originWhitelist={["*"]}
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: "#000" },
});
