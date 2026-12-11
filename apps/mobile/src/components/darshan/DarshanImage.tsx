import type { StyleProp, ImageStyle } from "react-native";
import { Image } from "expo-image";
import { getDarshanImageSource, type Darshan } from "@space-kharagpur/api";

/**
 * Both fields that locate the bytes plus the two that describe them. The
 * image fields are whatever getDarshanImageSource needs — a bucket path on
 * older rows, a Drive file id on newer ones; neither component cares which.
 */
type DarshanImageInfo = Pick<
  Darshan,
  "id" | "image_path" | "thumb_path" | "drive_file_id" | "drive_thumb_file_id" | "title" | "caption"
>;

function altText(darshan: DarshanImageInfo): string {
  return darshan.caption || darshan.title || "Deity Darshan photograph";
}

/**
 * Full-resolution image for the hero and full-screen viewer — the thumb
 * (or a downscaled transform, see getDarshanImageSource) shows instantly as a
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
      // Drive-backed images carry an Authorization header here; expo-image
      // passes it through on iOS/Android. On web it renders an <img>, which
      // ignores headers — the same token is in the URL for that case.
      source={getDarshanImageSource(darshan)}
      placeholder={getDarshanImageSource(darshan, { variant: "thumb" })}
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
      source={getDarshanImageSource(darshan, { variant: "thumb" })}
      cachePolicy="memory-disk"
      contentFit="cover"
      transition={150}
      style={style}
      accessibilityIgnoresInvertColors
      accessibilityLabel={altText(darshan)}
    />
  );
}
