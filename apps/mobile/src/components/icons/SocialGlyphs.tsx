import Svg, { Path, Rect } from "react-native-svg";
import { colors } from "@space-kharagpur/ui";

/**
 * Outline glyphs for the Social Media card. Drawn as line art in a single
 * accent color rather than each brand's official multi-color logo — the row
 * has to read as one set sitting on `accentSoft` chips, and brand palettes
 * side by side would fight both each other and the page.
 *
 * All share a 24×24 viewBox so they line up at any size.
 */
export type SocialGlyphName = "youtube" | "whatsapp";

export function SocialGlyph({
  name,
  size = 22,
  color = colors.accent,
}: {
  name: SocialGlyphName;
  size?: number;
  color?: string;
}) {
  const stroke = {
    stroke: color,
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    fill: "none",
  };

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === "youtube" ? (
        <>
          <Rect x="2.5" y="5.5" width="19" height="13" rx="4" {...stroke} />
          <Path d="M10.3 9.4v5.2l4.5-2.6z" {...stroke} />
        </>
      ) : null}

      {name === "whatsapp" ? (
        <>
          <Path d="M3.8 20.2 5 16.5A7.7 7.7 0 1 1 7.9 19.3z" {...stroke} />
          <Path d="M9.2 9c.3-.7.6-.7.9-.7h.7c.2 0 .5 0 .7.6l.7 1.7c.1.3 0 .5-.1.7l-.5.6c-.2.2-.3.4-.1.7a6 6 0 0 0 2.8 2.4c.3.1.5.1.7-.1l.6-.7c.2-.2.4-.2.6-.1l1.6.8c.3.1.5.3.5.5a2 2 0 0 1-1.6 1.7c-.7.1-1.6.1-4-1.4a9 9 0 0 1-3.3-3.7c-.4-1-.4-2.2.3-3z" {...stroke} />
        </>
      ) : null}
    </Svg>
  );
}
