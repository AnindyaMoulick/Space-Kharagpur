/**
 * Home screen palette: sky cyan canvas, white cards, navy text.
 *
 * Only the home dashboard (src/app/(drawer)/index.tsx and
 * src/components/home/*) uses this; every other screen keeps the app-wide
 * saffron/cream theme from @space-kharagpur/ui.
 *
 * Contrast rule: the canvas (#83D7EA) is light, so text sitting directly on
 * it is always `heading` or `body`. `accent` and `saffron` only appear as
 * fills (buttons, chips, dots) or as text on white cards.
 */
export const homeColors = {
  /** Screen canvas. */
  background: "#83D7EA",
  /** Cards. */
  surface: "#FFFFFF",
  /** Quiet fills on a card: image placeholders, pills. */
  surfaceIce: "#F5FCFE",
  /** Hairline around every card. */
  border: "#B8E8F3",
  /** Headings, card titles, the devotee's name, active icons. */
  heading: "#0D2B38",
  /** Descriptions, meta lines, secondary text. */
  body: "#2C5364",
  /** Primary actions: quick-action circles, active dots, links on cards. */
  accent: "#15849E",
  /** Tinted chip behind an accent glyph. */
  accentSoft: "#D6F1F8",
  /** Warm secondary accent, used sparingly. */
  saffron: "#E67E22",
} as const;
