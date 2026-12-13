/** "#RRGGBB" only: what the announcements.card_color column accepts. */
export const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

/** Turns "e67e22", "#E67E22" or "#e7e" into "#E67E22"; null if it isn't a colour. */
export function normalizeHex(input: string): string | null {
  let value = input.trim().replace(/^#/, "");
  if (/^[0-9A-Fa-f]{3}$/.test(value)) value = value.replace(/./g, (c) => c + c);
  return /^[0-9A-Fa-f]{6}$/.test(value) ? `#${value.toUpperCase()}` : null;
}

/**
 * White or near-black, whichever reads better on `background` (WCAG relative
 * luminance), so any colour an admin picks keeps the card's text legible.
 */
export function readableTextOn(background: string): "#FFFFFF" | "#1A1A1A" {
  const hex = normalizeHex(background);
  if (!hex) return "#FFFFFF";
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  // Contrast with white vs with #1A1A1A (luminance ≈ 0.010).
  return (1.05 / (luminance + 0.05)) >= ((luminance + 0.05) / 0.06) ? "#FFFFFF" : "#1A1A1A";
}

function relativeLuminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/**
 * Returns `background`, darkened just enough that white text on it meets
 * WCAG AA. `minContrast` defaults to 3, the AA level for large text
 * (bold 18.66px and up), which covers the home announcement titles
 * (bold 22–40px). Dark colours come back unchanged; light ones like cream
 * or gold become a deeper shade of the same hue.
 */
export function shadeForWhiteText(background: string, minContrast = 3): string {
  const hex = normalizeHex(background);
  if (!hex) return background;
  const maxLuminance = 1.05 / minContrast - 0.05;
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  for (let factor = 1; factor > 0; factor -= 0.02) {
    const shaded = `#${rgb
      .map((c) => Math.round(c * factor).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()}`;
    if (relativeLuminance(shaded) <= maxLuminance) return shaded;
  }
  return "#000000";
}
