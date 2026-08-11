import { Pressable, StyleSheet, Text, View } from "react-native";
import { useProfile, useTriggerYoutubeSync, useYoutubeSyncState } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";

/**
 * Admin-only strip at the top of the Classes screen. Renders nothing at
 * all for a normal devotee — a background job's health is not something
 * they can act on.
 *
 * The point of it is that the sync is invisible when it works: classes
 * just appear. When it stops working (expired API key, exhausted quota,
 * channel renamed) nothing appears, which looks exactly like "no new
 * classes this week". This makes the difference visible in the app rather
 * than only in the edge function's logs.
 *
 * Status is reported inline rather than through Alert.alert because
 * react-native-web's Alert is a hard no-op — see
 * apps/mobile/src/utils/confirm.ts for the same problem and why anything
 * that has to be seen on web cannot go through Alert.
 */
export function YoutubeSyncStatus() {
  const { isAdmin } = useProfile();
  const { data: state } = useYoutubeSyncState();
  const triggerSync = useTriggerYoutubeSync();

  if (!isAdmin) return null;
  if (!state) return null;

  const notConfigured = !state.channel_id;
  const result = triggerSync.data;

  let message: string;
  let tone: "neutral" | "danger" | "success" = "neutral";

  if (notConfigured) {
    message = "YouTube sync is not set up yet — no channel configured.";
    tone = "danger";
  } else if (triggerSync.error) {
    message =
      triggerSync.error instanceof Error ? triggerSync.error.message : "Sync failed. Try again.";
    tone = "danger";
  } else if (result) {
    message =
      result.status === "not_configured"
        ? (result.message ?? "No channel configured.")
        : `Synced ${state.channel_id} — ${result.inserted} new of ${result.scanned} checked.`;
    tone = result.status === "not_configured" ? "danger" : "success";
  } else if (state.last_error) {
    message = `Last sync failed: ${state.last_error}`;
    tone = "danger";
  } else {
    message = `${state.channel_id} · ${formatLastRun(state.last_success_at)}`;
  }

  return (
    <View style={[styles.container, tone === "danger" && styles.containerDanger]}>
      <Text style={[styles.message, tone === "danger" && styles.messageDanger]} numberOfLines={3}>
        {message}
      </Text>
      <Pressable
        style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
        onPress={() => triggerSync.mutate()}
        disabled={triggerSync.isPending}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>{triggerSync.isPending ? "Syncing…" : "Sync now"}</Text>
      </Pressable>
    </View>
  );
}

function formatLastRun(timestamp: string | null): string {
  if (!timestamp) return "never synced";

  const minutes = Math.floor((Date.now() - new Date(timestamp).getTime()) / 60000);
  if (minutes < 1) return "synced just now";
  if (minutes < 60) return `synced ${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `synced ${hours}h ago`;
  return `synced ${Math.floor(hours / 24)}d ago`;
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.neutral[100],
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral[200],
  },
  containerDanger: {
    backgroundColor: "rgba(224, 30, 55, 0.06)",
  },
  message: {
    ...typography.caption,
    flex: 1,
    color: colors.neutral[600],
  },
  messageDanger: {
    color: colors.semantic.danger,
  },
  button: {
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.saffron[500],
  },
  buttonPressed: {
    backgroundColor: colors.saffron[600],
  },
  buttonText: {
    ...typography.label,
    color: colors.neutral[0],
  },
});
