import { StyleSheet, Text, View } from "react-native";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";

/** Renders nothing when message is null — mount unconditionally, pass useToast()'s message straight through. */
export function ToastBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View style={styles.container} pointerEvents="none">
      <View style={styles.banner}>
        <Text style={styles.text}>{message}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: spacing.xxl,
    alignItems: "center",
  },
  banner: {
    backgroundColor: colors.neutral[900],
    borderRadius: radii.full,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    maxWidth: "85%",
  },
  text: {
    ...typography.bodyMedium,
    color: colors.neutral[0],
    textAlign: "center",
  },
});
