import { useState } from "react";
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { useTheme } from "../../theme/ThemeProvider";

/**
 * A remote image with a spinner on a tinted box while it loads, cached in
 * memory and on disk (expo-image) so it opens instantly next time and works
 * offline once seen.
 */
export function RemoteImage({
  uri,
  style,
  contentFit = "cover",
  accessibilityLabel,
}: {
  uri: string;
  style?: StyleProp<ViewStyle>;
  contentFit?: "cover" | "contain";
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const [loading, setLoading] = useState(true);
  return (
    <View style={[styles.box, { backgroundColor: theme.surfaceMuted }, style]}>
      <Image
        source={{ uri }}
        style={StyleSheet.absoluteFill}
        contentFit={contentFit}
        cachePolicy="memory-disk"
        transition={200}
        onLoadEnd={() => setLoading(false)}
        accessibilityIgnoresInvertColors
        accessibilityLabel={accessibilityLabel}
      />
      {loading ? <ActivityIndicator color={theme.accent} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
});
