/** Web build: a plain iframe does the job (no WebView on web). */
export function EmbedPlayer({ videoId }: { videoId: string }) {
  return (
    <iframe
      title="YouTube video player"
      src={`https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0`}
      style={{ width: "100%", height: "100%", border: 0, backgroundColor: "#000" }}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
    />
  );
}
