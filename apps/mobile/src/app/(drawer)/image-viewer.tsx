import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { spacing, typography } from "@space-kharagpur/ui";
import { ZoomableView } from "../../components/homeContent/ZoomableView";
import { useFullBleed } from "../../components/safeArea";

/**
 * Full-screen image with pinch / double-tap zoom and swipe-down to close.
 * Opened from announcement posters and event images: /image-viewer?uri=…&title=…
 */
export default function ImageViewerScreen() {
  useFullBleed();
  const { uri, title } = useLocalSearchParams<{ uri: string; title?: string }>();
  const insets = useSafeAreaInsets();
  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      {uri ? (
        <ZoomableView onDismiss={close}>
          <Image
            source={{ uri }}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            cachePolicy="memory-disk"
            accessibilityIgnoresInvertColors
            accessibilityLabel={title || "Image"}
          />
        </ZoomableView>
      ) : null}
      <View style={[styles.top, { paddingTop: insets.top + spacing.sm }]} pointerEvents="box-none">
        {title ? (
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <Pressable
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={({ pressed }) => [styles.close, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.closeGlyph}>✕</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Always black: a photo viewer, not part of the themed canvas.
  screen: {
    flex: 1,
    backgroundColor: "#000",
  },
  top: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  title: {
    ...typography.bodyMedium,
    flex: 1,
    color: "#FFF",
  },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  closeGlyph: {
    color: "#FFF",
    fontSize: 20,
  },
});
