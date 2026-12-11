import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Updates from "expo-updates";
import { colors, fontFamily, radii, spacing } from "@space-kharagpur/ui";

/** Don't hit the update server more than once per this window on foreground. */
const FOREGROUND_CHECK_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Over-the-air update prompt. When an update published with `eas update`
 * reaches this build's channel, a bar appears at the top of the screen with
 * an "Update" button: tapping it downloads the update (if it isn't already)
 * and restarts the app into it.
 *
 * expo-updates also checks once on every cold start by default, downloads
 * in the background and applies on the next cold start, so a user who never
 * taps the button still gets the update the time after next they open the app.
 * This component additionally checks whenever the app returns to the
 * foreground, so long-running sessions find out too.
 *
 * Renders nothing in Expo Go and dev builds (Updates.isEnabled is false).
 */
export function UpdateBanner() {
  const { isUpdateAvailable, isUpdatePending, isDownloading } = Updates.useUpdates();
  const [dismissed, setDismissed] = useState(false);
  const [applying, setApplying] = useState(false);
  const [failed, setFailed] = useState(false);
  const lastCheck = useRef(0);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!Updates.isEnabled) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      const now = Date.now();
      if (now - lastCheck.current < FOREGROUND_CHECK_INTERVAL_MS) return;
      lastCheck.current = now;
      Updates.checkForUpdateAsync().catch(() => {
        // Offline or server unreachable: try again next foreground.
      });
    });
    return () => subscription.remove();
  }, []);

  if (!Updates.isEnabled || dismissed || (!isUpdateAvailable && !isUpdatePending)) {
    return null;
  }

  const busy = applying || isDownloading;

  async function applyUpdate() {
    setApplying(true);
    setFailed(false);
    try {
      if (!isUpdatePending) {
        await Updates.fetchUpdateAsync();
      }
      await Updates.reloadAsync();
    } catch {
      setFailed(true);
      setApplying(false);
    }
  }

  return (
    <View style={[styles.container, { top: insets.top + spacing.sm }]} pointerEvents="box-none">
      <View style={styles.banner}>
        <Text style={styles.text} numberOfLines={2}>
          {failed ? "Update failed. Check your connection." : "A new version of the app is ready."}
        </Text>
        {!busy && (
          <Pressable onPress={() => setDismissed(true)} hitSlop={8} style={styles.later}>
            <Text style={styles.laterText}>Later</Text>
          </Pressable>
        )}
        <Pressable
          onPress={applyUpdate}
          disabled={busy}
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
          accessibilityRole="button"
          accessibilityLabel="Update the app now"
        >
          {busy ? (
            <ActivityIndicator size="small" color={colors.neutral[0]} />
          ) : (
            <Text style={styles.buttonText}>{failed ? "Retry" : "Update"}</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 900,
    elevation: 900,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.neutral[900],
    borderRadius: radii.full,
    paddingLeft: spacing.lg,
    paddingRight: spacing.xs,
    paddingVertical: spacing.xs,
    maxWidth: "94%",
  },
  text: {
    flexShrink: 1,
    fontFamily: fontFamily.medium,
    fontSize: 13,
    color: colors.neutral[0],
  },
  later: {
    paddingHorizontal: spacing.xs,
  },
  laterText: {
    fontFamily: fontFamily.medium,
    fontSize: 13,
    color: colors.neutral[300],
  },
  button: {
    minWidth: 76,
    alignItems: "center",
    backgroundColor: colors.accent,
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  buttonPressed: {
    opacity: 0.8,
  },
  buttonText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 13,
    color: colors.neutral[0],
  },
});
