import { Pressable, Text } from "react-native";
import { router } from "expo-router";
import { useCan } from "@space-kharagpur/api";
import { colors, spacing } from "@space-kharagpur/ui";

/**
 * Header shortcut to the admin Seva Report (who took which seva). Shown only
 * to devotees who can manage seva; renders nothing for everyone else.
 */
export function SevaReportButton({ kind }: { kind: "seva" | "daily" }) {
  const canManage = useCan().can("manage_seva");
  if (!canManage) return null;
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/seva/report", params: { kind } })}
      accessibilityRole="button"
      accessibilityLabel="Seva report: who took each seva"
      style={{
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: colors.neutral[100],
        alignItems: "center",
        justifyContent: "center",
        marginRight: spacing.sm,
      }}
    >
      <Text style={{ fontSize: 16 }}>📊</Text>
    </Pressable>
  );
}
