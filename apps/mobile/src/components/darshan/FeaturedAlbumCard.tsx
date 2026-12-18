import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import type { DarshanAlbum } from "@space-kharagpur/api";
import { colors, fontFamily, radii, shadows, spacing } from "@space-kharagpur/ui";
import { useDriveFolderCover } from "../../hooks/useDriveDarshan";
import { DrivePhoto } from "./DrivePhoto";

export const FEATURED_CARD_WIDTH = 208;
export const FEATURED_CARD_HEIGHT = 288;

/**
 * Portrait rounded Featured Album card backed by Google Drive:
 *  - Full-bleed cover photo loaded from Google Drive (explicit cover_drive_file_id
 *    or automatically the first photo inside drive_folder_id)
 *  - Dark bottom gradient scrim for legible typography
 *  - White bold album title
 *  - Soft yellow/cream "Deity Darshan" pill badge
 *  - Short 2-3 line description preview (truncated with ellipsis)
 *  - "See More →" link at the bottom opening the full album gallery
 */
export function FeaturedAlbumCard({
  album,
  onPress,
}: {
  album: DarshanAlbum;
  onPress: () => void;
}) {
  const { photo: coverPhoto } = useDriveFolderCover(album.drive_folder_id, album.cover_drive_file_id);
  const gradId = `scrim-${album.id.replace(/[^a-zA-Z0-9]/g, "")}`;
  const fallbackGradId = `fb-${album.id.replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${album.title}, ${album.badge_label || "Deity Darshan"}. See more.`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      {coverPhoto ? (
        <DrivePhoto
          photo={coverPhoto}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          spinnerColor={colors.gold[300]}
          label={`${album.title} cover photo`}
        />
      ) : (
        <View style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
            <Defs>
              <LinearGradient id={fallbackGradId} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#8B5E2F" />
                <Stop offset="1" stopColor="#4F2B12" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100" height="100" fill={`url(#${fallbackGradId})`} />
          </Svg>
          <View style={styles.fallbackGlyphWrap}>
            <Text style={styles.fallbackGlyph}>🪔</Text>
          </View>
        </View>
      )}

      {/* Smooth dark gradient scrim from mid-card to bottom */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#140C06" stopOpacity="0.06" />
              <Stop offset="0.38" stopColor="#140C06" stopOpacity="0.24" />
              <Stop offset="0.68" stopColor="#140C06" stopOpacity="0.72" />
              <Stop offset="1" stopColor="#120A05" stopOpacity="0.92" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill={`url(#${gradId})`} />
        </Svg>
      </View>

      <View style={styles.content}>
        <Text style={styles.title} numberOfLines={2} ellipsizeMode="tail">
          {album.title}
        </Text>

        <View style={styles.badge}>
          <Text style={styles.badgeText} numberOfLines={1}>
            {album.badge_label || "Deity Darshan"}
          </Text>
        </View>

        {album.description ? (
          <Text style={styles.description} numberOfLines={3} ellipsizeMode="tail">
            {album.description}
          </Text>
        ) : null}

        <Text style={styles.seeMore}>See More →</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: FEATURED_CARD_WIDTH,
    height: FEATURED_CARD_HEIGHT,
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: colors.primaryDark,
    ...shadows.card,
  },
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.985 }],
  },
  fallbackGlyphWrap: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "flex-start",
    paddingTop: spacing.xxl,
  },
  fallbackGlyph: {
    fontSize: 44,
    opacity: 0.75,
  },
  content: {
    flex: 1,
    justifyContent: "flex-end",
    padding: spacing.md + 2,
    gap: 7,
  },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: 18,
    lineHeight: 22,
    color: "#FFFFFF",
  },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: "#FBF0C9",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  badgeText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 11,
    lineHeight: 15,
    color: "#2B1B0E",
  },
  description: {
    fontFamily: fontFamily.regular,
    fontSize: 12,
    lineHeight: 17,
    color: "rgba(255, 255, 255, 0.9)",
  },
  seeMore: {
    fontFamily: fontFamily.semiBold,
    fontSize: 13,
    lineHeight: 18,
    color: "#FDE7B2",
    marginTop: 2,
  },
});
