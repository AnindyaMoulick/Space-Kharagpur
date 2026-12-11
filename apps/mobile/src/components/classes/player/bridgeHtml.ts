/**
 * The page the player's WebView loads: a YouTube IFrame Player API embed
 * plus the position-polling loop that drives the scrubber.
 *
 * Why a hand-written page rather than the plain /embed/ URL the old player
 * used: the custom control surface needs `getCurrentTime`,
 * `getVideoLoadedFraction`, `setPlaybackRate` and the state events, and none
 * of those exist without the IFrame API. The bare embed URL only gives us a
 * video and YouTube's own chrome.
 *
 * The polling loop lives *inside* the page rather than in a native timer
 * calling injectJavaScript. One timer, in the place the readings come from,
 * is the least jittery arrangement available — and jitter here is what the
 * bridge prototype (classes/video/bridge-test.tsx) exists to measure.
 *
 * Everything the native side needs comes back through postMessage:
 *
 *   ready   { duration }             — player constructed, controls usable
 *   tick    { t, buffered }          — every POLL_MS while it exists
 *   state   { state }                — YT.PlayerState (1 = playing, 2 = paused, 0 = ended)
 *   options { captions }             — whether a captions module exists on this video
 *   error   { code }
 */

/** The scrubber's heartbeat. 250ms with interpolation between ticks reads as smooth. */
export const POLL_MS = 250;

export function buildBridgeHtml(youtubeId: string, startAt: number): string {
  // Only ever an 11-character YouTube id (extractYoutubeId guarantees the
  // shape) and a number, but both are still constrained here rather than
  // interpolated raw — this string becomes executable page content.
  const safeId = youtubeId.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeStart = Math.max(0, Math.floor(startAt));

  return `<!doctype html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
    <style>
      html, body { margin: 0; padding: 0; background: #000; height: 100%; overflow: hidden; }
      #player { width: 100%; height: 100%; }
      /* The surface above this owns every gesture. Without this, taps land
         on the iframe and YouTube's own overlay answers them. */
      #shield { position: absolute; inset: 0; }
    </style>
  </head>
  <body>
    <div id="player"></div>
    <div id="shield"></div>
    <script>
      var post = function (payload) {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      };

      var player = null;
      var timer = null;

      function startPolling() {
        if (timer) return;
        timer = setInterval(function () {
          if (!player || !player.getCurrentTime) return;
          post({
            type: 'tick',
            t: player.getCurrentTime(),
            buffered: player.getVideoLoadedFraction ? player.getVideoLoadedFraction() : 0
          });
        }, ${POLL_MS});
      }

      window.onYouTubeIframeAPIReady = function () {
        player = new YT.Player('player', {
          videoId: '${safeId}',
          host: 'https://www.youtube-nocookie.com',
          playerVars: {
            // No YouTube chrome at all: the app draws every control. fs=0
            // and disablekb=1 remove the two it would otherwise keep.
            controls: 0,
            playsinline: 1,
            disablekb: 1,
            rel: 0,
            iv_load_policy: 3,
            fs: 0,
            modestbranding: 1,
            start: ${safeStart}
          },
          events: {
            onReady: function () {
              post({ type: 'ready', duration: player.getDuration() });
              // getOptions() is the only way to know whether this video has
              // captions at all. Undocumented, so it is feature-detected
              // rather than trusted — a dead CC button is worse than none.
              var options = [];
              try { options = player.getOptions() || []; } catch (e) { options = []; }
              post({ type: 'options', captions: options.indexOf('captions') !== -1 || options.indexOf('cc') !== -1 });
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

      var tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      document.body.appendChild(tag);
    </script>
  </body>
</html>`;
}
