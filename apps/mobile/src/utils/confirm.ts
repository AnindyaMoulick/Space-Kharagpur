import { Alert, Platform } from "react-native";

/**
 * Cross-platform "are you sure?" confirmation, resolving to whether the
 * destructive action was confirmed. Needed because react-native-web's
 * Alert.alert() is a hard no-op on web (see react-native-web/dist/exports/
 * Alert — `static alert() {}`), so the native two-button Alert.alert pattern
 * used elsewhere in this app silently does nothing when running in a
 * browser: no dialog ever appears, and the confirm button's onPress (where
 * the actual mutation lives) never fires. window.confirm is the web
 * equivalent; native platforms still get the normal Alert.alert dialog.
 */
export function confirmDestructive(title: string, message: string, confirmLabel = "Delete"): Promise<boolean> {
  if (Platform.OS === "web") {
    return Promise.resolve(typeof window !== "undefined" ? window.confirm(`${title}\n\n${message}`) : false);
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
      { text: confirmLabel, style: "destructive", onPress: () => resolve(true) },
    ]);
  });
}
