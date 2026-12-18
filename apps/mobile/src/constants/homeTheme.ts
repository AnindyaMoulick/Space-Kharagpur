import { useMemo } from "react";
import { useWindowDimensions } from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import type { AppTheme } from "../theme/themes";

/**
 * Maximum width of the Home column on tablets and desktop web so cards,
 * carousels, and banners stay balanced instead of stretching edge to edge.
 */
export const HOME_MAX_WIDTH = 540;

/** Effective width of the Home canvas (clamped on desktop/tablet web). */
export function useHomeWidth(): number {
  const { width } = useWindowDimensions();
  return Math.min(width, HOME_MAX_WIDTH);
}

/**
 * Home screen colours, derived from the chosen app theme (see
 * src/theme/themes.ts) with temple-gold ceremonial accents.
 */
export type HomeColors = {
  isDark: boolean;
  /** Screen canvas. */
  background: string;
  /** Outer backdrop on wide desktop screens flanking the centered column. */
  canvasBackdrop: string;
  /** The sticky top bar with the greeting. */
  header: string;
  headerText: string;
  /** Subtle translucent pill background sitting on top of the header. */
  headerPill: string;
  /** Cards. */
  surface: string;
  /** Quiet fills on a card: image placeholders, pills. */
  surfaceIce: string;
  /** Hairline around every card. */
  border: string;
  /** Headings, card titles, active icons. */
  heading: string;
  /** Descriptions, meta lines, secondary text. */
  body: string;
  /** Primary action color. */
  accent: string;
  /** Text/icons drawn on top of `accent`. */
  onAccent: string;
  /** Tinted chip behind an accent glyph. */
  accentSoft: string;
  /** Ceremonial temple gold trim, lotus dividers, and subtle borders. */
  gold: string;
  /** Soft gold tint for devotional badges and medallions. */
  goldSoft: string;
  /** Semantic live indicator for "Darshan Open". */
  liveOpen: string;
  liveOpenSoft: string;
  /** Semantic indicator for "Darshan Closed". */
  liveClosed: string;
  liveClosedSoft: string;
};

export function homeColorsFor(t: AppTheme): HomeColors {
  return {
    isDark: t.dark,
    background: t.background,
    canvasBackdrop: t.dark ? "#181B20" : t.surfaceMuted,
    header: t.header,
    headerText: t.headerText,
    headerPill: t.dark ? "rgba(26, 26, 26, 0.14)" : "rgba(255, 255, 255, 0.28)",
    surface: t.surface,
    surfaceIce: t.surfaceMuted,
    border: t.divider,
    heading: t.text,
    body: t.textSecondary,
    accent: t.accent,
    onAccent: t.buttonText,
    accentSoft: t.accentSoft,
    gold: t.dark ? "#E5B95C" : "#B88224",
    goldSoft: t.dark ? "rgba(229, 185, 92, 0.16)" : "#FBF3E2",
    liveOpen: t.dark ? "#4ADE80" : "#15803D",
    liveOpenSoft: t.dark ? "rgba(74, 222, 128, 0.16)" : "#DCFCE7",
    liveClosed: t.dark ? "#FBBF24" : "#B45309",
    liveClosedSoft: t.dark ? "rgba(251, 191, 36, 0.16)" : "#FEF3C7",
  };
}

/** The home colours for the current theme. */
export function useHomeColors(): HomeColors {
  const theme = useTheme();
  return useMemo(() => homeColorsFor(theme), [theme]);
}

/** Home styles that follow the theme. `factory` must be defined at module level. */
export function useHomeStyles<T>(factory: (c: HomeColors) => T): T {
  const c = useHomeColors();
  return useMemo(() => factory(c), [factory, c]);
}
