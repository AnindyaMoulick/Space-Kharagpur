import { useWindowDimensions } from "react-native";
import { spacing } from "@space-kharagpur/ui";

/**
 * Responsive measurements for the Daily Seva screen.
 *
 * Built on useWindowDimensions() rather than Dimensions.get() so every value
 * recomputes on rotation and on a browser window resize — the hook re-renders
 * its consumers, no listener wiring needed.
 *
 * Nothing here is keyed off a device: the only inputs are the current window
 * width and the theme's own spacing/type scale, so a 320pt phone, a landscape
 * tablet and a 2560px desktop all fall out of the same arithmetic.
 */

/**
 * The schedule is a single-column mobile design. Past this width it stops
 * getting wider and centers instead — a date strip stretched across a desktop
 * monitor reads as broken, not spacious.
 */
export const CONTENT_MAX_WIDTH = 720;

/** The footprint one date tile would like to occupy, gap included. */
const TILE_TARGET_FOOTPRINT = 84;
const TILE_MIN_WIDTH = 56;
const TILE_MAX_WIDTH = 104;
/** Never fewer than this many tiles visible, however narrow the window. */
const MIN_VISIBLE_TILES = 4;
/** …and never so many that each becomes a sliver on a wide screen. */
const MAX_VISIBLE_TILES = 8;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function useDailySevaLayout() {
  const { width } = useWindowDimensions();

  // A breakpoint, not a device check: narrow windows get tighter gutters so
  // the content keeps its width, wide ones get the app's normal gutter.
  const horizontalPadding = width < 380 ? spacing.md : spacing.lg;
  const contentWidth = Math.min(width, CONTENT_MAX_WIDTH);
  const available = Math.max(0, contentWidth - horizontalPadding * 2);
  const gap = spacing.sm;

  // How many tiles fit at the ideal footprint, then share the leftover width
  // between them — so tiles grow into a wide window instead of leaving a
  // ragged gap, and shrink (to a floor) on a narrow one instead of overflowing.
  const fitting = Math.floor((available + gap) / (TILE_TARGET_FOOTPRINT + gap));
  const visibleTiles = clamp(fitting, MIN_VISIBLE_TILES, MAX_VISIBLE_TILES);
  const tileWidth = clamp(
    Math.floor((available - gap * (visibleTiles - 1)) / visibleTiles),
    TILE_MIN_WIDTH,
    TILE_MAX_WIDTH,
  );

  // Type scales with the tile it sits in, within bounds that keep it legible
  // at one end and stop it ballooning at the other.
  const dayFontSize = Math.round(clamp(tileWidth * 0.36, 18, 26));
  const weekdayFontSize = Math.round(clamp(tileWidth * 0.19, 10, 13));
  const badgeFontSize = Math.round(clamp(weekdayFontSize * 0.82, 9, 11));

  const tilePaddingVertical = spacing.sm;
  /**
   * A *minimum* derived from what the tile contains — its three line boxes
   * plus its own padding — not a pinned height. The tile still measures its
   * real content; this only guarantees the floor moves with the font sizes
   * above, so no combination of window size collapses it.
   */
  const tileMinHeight = Math.round(
    tilePaddingVertical * 2 +
      weekdayFontSize * 1.35 +
      dayFontSize * 1.3 +
      badgeFontSize * 1.5 +
      spacing.xs,
  );

  return {
    width,
    contentWidth,
    horizontalPadding,
    gap,
    visibleTiles,
    tileWidth,
    tileMinHeight,
    tilePaddingVertical,
    dayFontSize,
    weekdayFontSize,
    badgeFontSize,
  };
}
