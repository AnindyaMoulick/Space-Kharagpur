import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { Link } from "expo-router";
import { useNotifications } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";

export default function NotificationsScreen() {
  const refreshControl = usePullToRefresh();
  const { data: notifications, isLoading, error } = useNotifications();

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>Loading notifications…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={[typography.body, { color: colors.semantic.danger }]}>
          Couldn&apos;t load notifications.
        </Text>
      </View>
    );
  }

  return (
    <FlatList
      refreshControl={refreshControl}
      style={styles.list}
      contentContainerStyle={styles.listContent}
      data={notifications}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={
        <Text style={styles.retentionNote}>
          Notices older than 1 month are automatically removed.
        </Text>
      }
      ListEmptyComponent={
        <View style={styles.centered}>
          <Text style={typography.body}>No announcements yet.</Text>
        </View>
      }
      renderItem={({ item }) => (
        <Link
          href={{ pathname: "/notifications/[notificationId]", params: { notificationId: item.id } }}
          asChild
        >
          <Pressable style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}>
            <View style={styles.cardHeader}>
              <View
                style={[
                  styles.typeBadge,
                  { backgroundColor: item.type === "reminder" ? colors.gold[100] : colors.saffron[100] },
                ]}
              >
                <Text
                  style={[
                    styles.typeBadgeText,
                    { color: item.type === "reminder" ? colors.gold[700] : colors.saffron[700] },
                  ]}
                >
                  {item.type === "reminder" ? "Reminder" : "Announcement"}
                </Text>
              </View>
              {item.send_at && new Date(item.send_at) > new Date() ? (
                <Text style={styles.scheduled}>Scheduled</Text>
              ) : null}
            </View>
            <Text style={styles.cardMessage} numberOfLines={2}>
              {item.message}
            </Text>
            <Text style={styles.cardMeta}>{new Date(item.created_at).toLocaleString()}</Text>
          </Pressable>
        </Link>
      )}
    />
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  list: {
    flex: 1,
    backgroundColor: colors.neutral[50],
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.huge,
  },
  retentionNote: {
    ...typography.caption,
    color: colors.neutral[500],
    textAlign: "center",
    marginBottom: spacing.xs,
  },
  card: {
    backgroundColor: colors.neutral[0],
    borderRadius: radii.md,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  cardPressed: {
    backgroundColor: colors.neutral[100],
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  typeBadge: {
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  typeBadgeText: {
    ...typography.label,
  },
  scheduled: {
    ...typography.label,
    color: colors.neutral[500],
  },
  cardMessage: {
    ...typography.body,
    color: colors.neutral[800],
    marginTop: spacing.sm,
  },
  cardMeta: {
    ...typography.caption,
    color: colors.neutral[400],
    marginTop: spacing.sm,
  },
});
