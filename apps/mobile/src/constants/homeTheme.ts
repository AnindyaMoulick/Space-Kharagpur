import { useMemo } from "react";
import { useTheme } from "../theme/ThemeProvider";
import type { AppTheme } from "../theme/themes";

/**
 * Home screen colours, derived from the chosen app theme (see
 * src/theme/themes.ts). The home components take these names; the values
 * follow whichever theme the devotee picked in Settings.
 *
 * Contrast rule: text sitting directly on `background` is always `heading`
 * or `body`. `accent` appears as fills (circles, dots) or as text on cards.
 */
export type HomeColors = {
  /** Screen canvas. */
  background: string;
  /** The sticky top bar with the greeting. */
  header: string;
  headerText: string;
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
  /** Quick-action circles, active dots, links on cards. */
  accent: string;
  /** Tinted chip behind an accent glyph. */
  accentSoft: string;
};

export function homeColorsFor(t: AppTheme): HomeColors {
  return {
    background: t.background,
    header: t.header,
    headerText: t.headerText,
    surface: t.surface,
    surfaceIce: t.surfaceMuted,
    border: t.divider,
    heading: t.text,
    body: t.textSecondary,
    accent: t.accent,
    accentSoft: t.accentSoft,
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
