import { useRef } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { Button } from "../forms/ui";
import { expoCamera } from "./camera";

// Live QR scanner for the check-in screen. Only rendered when expoCamera is
// available (see camera.ts). `paused` stops new scans while a result is on
// screen, so one pass held in front of the camera isn't sent over and over.

const SAME_CODE_COOLDOWN_MS = 3000;

export function CameraScanner({ paused, onScan }: { paused: boolean; onScan: (data: string) => void }) {
  const camera = expoCamera!;
  const [permission, requestPermission] = camera.useCameraPermissions();
  const last = useRef<{ data: string; at: number } | null>(null);

  if (!permission) {
    return (
      <View style={[styles.frame, styles.center]}>
        <Text style={styles.note}>Starting camera…</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={[styles.frame, styles.center, styles.padded]}>
        <Text style={styles.note}>
          {permission.canAskAgain
            ? "Allow camera access to scan passes."
            : "Camera access is turned off for this app. Turn it on in your phone's settings, or type the code below."}
        </Text>
        {permission.canAskAgain ? <Button title="Allow camera" onPress={requestPermission} /> : null}
      </View>
    );
  }

  const CameraView = camera.CameraView;
  return (
    <View style={styles.frame}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={
          paused
            ? undefined
            : ({ data }) => {
                const now = Date.now();
                if (last.current && last.current.data === data && now - last.current.at < SAME_CODE_COOLDOWN_MS) {
                  return;
                }
                last.current = { data, at: now };
                onScan(data);
              }
        }
      />
      <View pointerEvents="none" style={styles.overlay}>
        <View style={[styles.target, paused && styles.targetPaused]} />
      </View>
      {Platform.OS === "web" ? (
        <Text style={styles.webNote}>If the camera doesn’t pick up the QR here, type the code below.</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: "100%",
    aspectRatio: 1,
    maxHeight: 360,
    alignSelf: "center",
    borderRadius: radii.lg,
    overflow: "hidden",
    backgroundColor: colors.neutral[900],
  },
  center: { alignItems: "center", justifyContent: "center" },
  padded: { padding: spacing.lg, gap: spacing.md },
  note: { ...typography.body, color: colors.neutral[0], textAlign: "center" },
  overlay: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" },
  target: {
    width: "62%",
    aspectRatio: 1,
    borderWidth: 3,
    borderColor: colors.saffron[400],
    borderRadius: radii.lg,
  },
  targetPaused: { borderColor: colors.neutral[400], opacity: 0.6 },
  webNote: {
    ...typography.caption,
    position: "absolute",
    bottom: spacing.sm,
    left: spacing.sm,
    right: spacing.sm,
    textAlign: "center",
    color: colors.neutral[0],
  },
});
