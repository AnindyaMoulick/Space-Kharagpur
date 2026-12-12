import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle, G, Path } from "react-native-svg";
import { useHomeColors } from "../../constants/homeTheme";

export type OrnamentCorner = "tl" | "tr" | "bl" | "br";

/**
 * Paisley line-art watermark, used in the corners of banner cards and
 * behind the home header.
 *
 * Always line art, never a solid fill, and always low opacity — it's a
 * watermark the eye should read as texture, not as an illustration
 * competing with the card's own title. The default opacity sits in the
 * 10–20% band the design language allows; going above that is what makes a
 * card start looking busy.
 *
 * Drawn once in a 100×100 viewBox and flipped per corner with scale
 * transforms, so all four corners come from one path rather than four
 * hand-mirrored ones.
 */
export function PaisleyOrnament({
  corner = "tl",
  size = 96,
  color: colorProp,
  opacity = 0.15,
  style,
}: {
  corner?: OrnamentCorner;
  size?: number;
  color?: string;
  /** 0–1. Keep between 0.1 and 0.2 unless you have a reason. */
  opacity?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const homeColors = useHomeColors();
  const color = colorProp ?? homeColors.accent;
  // The base drawing points into the top-left corner; the other three are
  // that same drawing mirrored on one or both axes.
  const flipX = corner === "tr" || corner === "br" ? -1 : 1;
  const flipY = corner === "bl" || corner === "br" ? -1 : 1;

  const positionStyle: ViewStyle = {
    position: "absolute",
    top: corner === "tl" || corner === "tr" ? 0 : undefined,
    bottom: corner === "bl" || corner === "br" ? 0 : undefined,
    left: corner === "tl" || corner === "bl" ? 0 : undefined,
    right: corner === "tr" || corner === "br" ? 0 : undefined,
  };

  return (
    <View pointerEvents="none" style={[positionStyle, style]}>
      <Svg width={size} height={size} viewBox="0 0 100 100" opacity={opacity}>
        {/* translate-then-scale (rather than scale alone) keeps the mirrored
            copies inside the viewBox instead of drawing off-canvas. */}
        <G
          transform={`translate(${flipX < 0 ? 100 : 0}, ${flipY < 0 ? 100 : 0}) scale(${flipX}, ${flipY})`}
          stroke={color}
          strokeWidth={1.6}
          strokeLinecap="round"
          fill="none"
        >
          {/* Outer teardrop, curling back on itself. */}
          <Path d="M12 88 C 6 62, 16 32, 40 18 C 60 6, 84 12, 90 30 C 95 45, 84 58, 70 56 C 58 54, 52 43, 58 34 C 63 27, 74 27, 77 35" />
          {/* Inner echo of the same curl, offset inward. */}
          <Path d="M24 82 C 20 62, 28 40, 46 30 C 60 22, 76 26, 79 38" />
          {/* Vine trailing out of the tail. */}
          <Path d="M12 88 C 26 86, 34 78, 36 68" />
          <Path d="M36 68 C 44 72, 52 70, 56 64" />
          {/* Petal dots along the spine. */}
          <Circle cx="70" cy="41" r="3" />
          <Circle cx="50" cy="24" r="2.4" />
          <Circle cx="30" cy="36" r="2" />
        </G>
      </Svg>
    </View>
  );
}

/**
 * The pair of ornaments a banner card wears — top-left and top-right.
 * Absolutely positioned, so the card itself just needs `overflow: hidden`.
 */
export function BannerOrnaments({ size = 96, opacity = 0.15 }: { size?: number; opacity?: number }) {
  return (
    <>
      <PaisleyOrnament corner="tl" size={size} opacity={opacity} />
      <PaisleyOrnament corner="tr" size={size} opacity={opacity} />
    </>
  );
}

export const ornamentStyles = StyleSheet.create({
  /** Cards carrying ornaments need this, or the paisley bleeds past the radius. */
  clip: {
    overflow: "hidden",
  },
});
