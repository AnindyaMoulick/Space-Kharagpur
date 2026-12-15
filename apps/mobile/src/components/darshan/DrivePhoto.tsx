import { useState } from "react";
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import type { DarshanPhoto } from "../../utils/driveDarshan";
import { driveHeaders } from "../../utils/driveDarshan";

/**
 * One Darshan photo from Google Drive. expo-image keeps it on disk under the
 * Drive file id, so it downloads once and still shows offline. A spinner
 * sits behind it until the first bytes arrive.
 */
export function DrivePhoto({
  photo,
  style,
  contentFit = "cover",
  spinnerColor = "#999999",
  label = "Deity Darshan photograph",
}: {
  photo: DarshanPhoto;
  style?: StyleProp<ViewStyle>;
  contentFit?: "cover" | "contain";
  spinnerColor?: string;
  label?: string;
}) {
  const [loaded, setLoaded] = useState(false);
  // Falls back to the original file if Drive's resized copy won't load
  // (its link expires after a while).
  const [useOriginal, setUseOriginal] = useState(false);
  const uri = useOriginal ? photo.fullUri : photo.uri;
  return (
    <View style={style}>
      {!loaded ? (
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <ActivityIndicator color={spinnerColor} />
        </View>
      ) : null}
      <Image
        source={{ uri, headers: driveHeaders(), cacheKey: `drive-darshan-${photo.id}` }}
        cachePolicy="disk"
        contentFit={contentFit}
        transition={200}
        recyclingKey={photo.id}
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (!useOriginal && photo.uri !== photo.fullUri) setUseOriginal(true);
          else setLoaded(true);
        }}
        style={StyleSheet.absoluteFill}
        accessibilityIgnoresInvertColors
        accessibilityLabel={label}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: "center",
    justifyContent: "center",
  },
});
