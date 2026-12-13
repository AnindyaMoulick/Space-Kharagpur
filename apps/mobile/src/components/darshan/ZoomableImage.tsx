import { StyleSheet } from "react-native";
import type { Darshan } from "@space-kharagpur/api";
import { DarshanImage } from "./DarshanImage";
import { ZoomableView } from "../homeContent/ZoomableView";

/**
 * Pinch-to-zoom + double-tap zoom + swipe-down-to-dismiss for one darshan
 * in the full-screen viewer. Swipe left/right *between* darshans is the
 * containing screen's job (a paging FlatList — see (drawer)/darshan/[id].tsx)
 * since it has to know the current result set; this component only owns
 * gestures on a single image. The gestures themselves live in ZoomableView.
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
  return (
    <ZoomableView onDismiss={onDismiss} onSingleTap={onSingleTap}>
      <DarshanImage darshan={darshan} style={StyleSheet.absoluteFill} contentFit="contain" />
    </ZoomableView>
  );
}
