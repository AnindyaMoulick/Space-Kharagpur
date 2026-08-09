import type { StyleProp, ImageStyle } from "react-native";
import { Image } from "expo-image";
import { getDarshanImageUrl, getDarshanThumbUrl, type Darshan } from "@space-kharagpur/api";

type DarshanImageInfo = Pick<Darshan, "image_path" | "thumb_path" | "title" | "caption">;

function altText(darshan: DarshanImageInfo): string {
  return darshan.caption || darshan.title || "Deity Darshan photograph";
}

/**
 * Full-resolution image for the hero and full-screen viewer — the thumb
 * (or a downscaled transform, see getDarshanThumbUrl) shows instantly as a
 * placeholder while the full image loads in behind it, memory+disk cached
 * so re-opening the same darshan is instant.
 */
export function DarshanImage({
  darshan,
  style,
  contentFit = "cover",
}: {
  darshan: DarshanImageInfo;
  style?: StyleProp<ImageStyle>;
  contentFit?: "cover" | "contain";
}) {
  return (
    <Image
      source={{ uri: getDarshanImageUrl(darshan.image_path) }}
      placeholder={{ uri: getDarshanThumbUrl(darshan) }}
      placeholderContentFit="cover"
      cachePolicy="memory-disk"
      contentFit={contentFit}
      transition={200}
      style={style}
      accessibilityIgnoresInvertColors
      accessibilityLabel={altText(darshan)}
    />
  );
}

/** Thumbnail-quality image for grid tiles (archive, favorites, today's slot strip) — never loads full-res into a scrolling list. */
export function DarshanThumb({
  darshan,
  style,
}: {
  darshan: DarshanImageInfo;
  style?: StyleProp<ImageStyle>;
}) {
  return (
    <Image
      source={{ uri: getDarshanThumbUrl(darshan) }}
      cachePolicy="memory-disk"
      contentFit="cover"
      transition={150}
      style={style}
      accessibilityIgnoresInvertColors
      accessibilityLabel={altText(darshan)}
    />
  );
}
