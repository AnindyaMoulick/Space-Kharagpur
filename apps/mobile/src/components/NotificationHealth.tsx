import { useCallback, useEffect, useState } from "react";
import { AppState, Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { radii, spacing, typography } from "@space-kharagpur/ui";
import type { AppTheme } from "../theme/themes";
import { useThemedStyles } from "../theme/ThemeProvider";

const TIP_DISMISSED_KEY = "push-oem-tip-dismissed";
/** Brands whose battery savers are known to hold back or drop notifications. */
const AGGRESSIVE_OEMS = /xiaomi|redmi|poco|oppo|realme|vivo|iqoo|oneplus|huawei|honor|meizu|tecno|infinix/i;

/**
 * Top of Settings: a "Turn on notifications" banner while they're off or
 * blocked (opens this app's page in the phone's settings), and, once, on
 * Xiaomi/Redmi/POCO (MIUI), Oppo, Vivo and similar phones, a tip about
 * autostart and battery restrictions. Renders nothing otherwise.
 */
export function NotificationHealth() {
  const styles = useThemedStyles(makeStyles);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [showTip, setShowTip] = useState(false);

  const check = useCallback(() => {
    Notifications.getPermissionsAsync()
      .then((p) => setEnabled(p.granted))
      .catch(() => setEnabled(null));
  }, []);

  useEffect(() => {
    if (Platform.OS === "web") return;
    check();
    // Back from the phone's settings: re-check.
    const sub = AppState.addEventListener("change", (state) => state === "active" && check());
    if (Platform.OS === "android" && AGGRESSIVE_OEMS.test(`${Device.manufacturer ?? ""} ${Device.brand ?? ""}`)) {
      AsyncStorage.getItem(TIP_DISMISSED_KEY).then((v) => setShowTip(!v));
    }
    return () => sub.remove();
  }, [check]);

  const turnOn = async () => {
    const p = await Notifications.getPermissionsAsync();
    if (!p.granted && p.canAskAgain) {
      const r = await Notifications.requestPermissionsAsync();
      setEnabled(r.granted);
      if (r.granted) return;
    }
    Linking.openSettings();
  };

  const dismissTip = () => {
    setShowTip(false);
    AsyncStorage.setItem(TIP_DISMISSED_KEY, "1");
  };

  if (Platform.OS === "web") return null;

  return (
    <>
      {enabled === false ? (
        <Pressable
          onPress={turnOn}
          accessibilityRole="button"
          style={({ pressed }) => [styles.banner, pressed && styles.pressed]}
        >
          <View style={styles.bannerText}>
            <Text style={styles.bannerTitle}>Notifications are off</Text>
            <Text style={styles.bannerBody}>You won&apos;t hear about new notices, events or admin replies.</Text>
          </View>
          <Text style={styles.bannerAction}>Turn on</Text>
        </Pressable>
      ) : null}
      {showTip ? (
        <View style={styles.tip}>
          <Text style={styles.tipTitle}>Not getting notifications?</Text>
          <Text style={styles.tipBody}>
            On this phone, open Settings → Apps → Space Kharagpur, turn on Autostart, and set Battery saver to
            &quot;No restrictions&quot;. Otherwise the phone may hold notifications back while the app is closed.
          </Text>
          <View style={styles.tipActions}>
            <Pressable onPress={() => Linking.openSettings()} accessibilityRole="button" hitSlop={8}>
              <Text style={styles.bannerAction}>Open settings</Text>
            </Pressable>
            <Pressable onPress={dismissTip} accessibilityRole="button" hitSlop={8}>
              <Text style={styles.tipDismiss}>Got it</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </>
  );
}

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    banner: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
      margin: spacing.lg,
      marginBottom: 0,
      padding: spacing.md,
      borderRadius: radii.md,
      backgroundColor: t.accentSoft,
      minHeight: 48,
    },
    pressed: { opacity: 0.85 },
    bannerText: { flex: 1 },
    bannerTitle: { ...typography.bodyMedium, color: t.text },
    bannerBody: { ...typography.caption, color: t.textSecondary },
    bannerAction: { ...typography.label, fontSize: 14, color: t.accent },
    tip: {
      margin: spacing.lg,
      marginBottom: 0,
      padding: spacing.md,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: t.divider,
      backgroundColor: t.surface,
      gap: spacing.xs,
    },
    tipTitle: { ...typography.bodyMedium, color: t.text },
    tipBody: { ...typography.caption, color: t.textSecondary },
    tipActions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.xl, marginTop: spacing.sm },
    tipDismiss: { ...typography.label, fontSize: 14, color: t.textSecondary },
  });
