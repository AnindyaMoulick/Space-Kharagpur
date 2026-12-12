import { Pressable, StyleSheet, Text, View } from "react-native";
import { Link } from "expo-router";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import type { Darshan } from "@space-kharagpur/api";
import { radii, spacing, typography } from "@space-kharagpur/ui";
import { useHomeStyles, type HomeColors } from "../../constants/homeTheme";
import { DarshanImage } from "../darshan/DarshanImage";

/** 16:10 — wider than the 4:3 most darshan photographs are shot at, so it crops to a band. */
const ASPECT = 16 / 10;

function HeartGlyph({ filled }: { filled: boolean }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path
        d="M12 20.5 3.8 12.6a5 5 0 0 1 0-7.1 5 5 0 0 1 7.1 0l1.1 1.1 1.1-1.1a5 5 0 0 1 7.1 0 5 5 0 0 1 0 7.1z"
        fill={filled ? "#FFFFFF" : "none"}
        stroke="#FFFFFF"
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * The day's darshan as one large hero image, with a heart on the left and
 * the caption on the right, both sitting on a dark gradient scrim so white
 * text stays legible over whatever the photograph happens to be.
 *
 * The scrim is an SVG gradient rather than expo-linear-gradient: react-native-svg
 * is already here for the paisley ornaments, and this saves a second
 * gradient dependency for one overlay.
 *
 * No like *count* is shown, deliberately. `darshan_favorites` is scoped by
 * RLS to the devotee who created the row (`devotee_id = auth.uid()`), so a
 * client literally cannot count everyone's favorites — that needs a
 * security-definer function or an aggregate column, which is backend work,
 * not a design change. The heart still reflects and toggles the viewer's
 * own favorite.
 */
export function DarshanHero({
  darshan,
  isFavorite,
  onToggleFavorite,
  width,
}: {
  darshan: Darshan;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  width: number;
}) {
  const styles = useHomeStyles(makeStyles);
  const height = width / ASPECT;
  const caption = darshan.caption || darshan.title || "";

  return (
    <View style={[styles.wrapper, { width, height }]}>
      <Link href={{ pathname: "/darshan/[id]", params: { id: darshan.id } }} asChild>
        <Pressable style={StyleSheet.absoluteFill}>
          <DarshanImage darshan={darshan} style={StyleSheet.absoluteFill} />
        </Pressable>
      </Link>

      {/* Bottom-up scrim: transparent at the top of the band, ~55% black at
          the very bottom where the text sits. */}
      <Svg style={styles.scrim} width="100%" height="45%" pointerEvents="none">
        <Defs>
          <LinearGradient id="darshanScrim" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#000000" stopOpacity="0" />
            <Stop offset="1" stopColor="#000000" stopOpacity="0.55" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#darshanScrim)" />
      </Svg>

      <View style={styles.overlayRow}>
        <Pressable
          onPress={onToggleFavorite}
          accessibilityRole="button"
          accessibilityLabel={isFavorite ? "Remove from favorites" : "Add to favorites"}
          hitSlop={10}
          style={styles.heart}
        >
          <HeartGlyph filled={isFavorite} />
        </Pressable>
        {caption ? (
          <Text style={styles.caption} numberOfLines={2}>
            {caption}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const makeStyles = (homeColors: HomeColors) =>
  StyleSheet.create({
  wrapper: {
    borderRadius: radii.lg,
    overflow: "hidden",
    backgroundColor: homeColors.surfaceIce,
  },
  scrim: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
  },
  overlayRow: {
    position: "absolute",
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  heart: {
    padding: spacing.xs,
  },
  caption: {
    ...typography.caption,
    color: "#FFFFFF",
    flex: 1,
    textAlign: "right",
  },
});
