import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { Link } from "expo-router";
import { formatDevoteeDisplayName, useDevotee, useAllThreads, useProfile } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { AdminMessageThread } from "../../../components/AdminMessageThread";
import type { ThreadSummary } from "@space-kharagpur/api";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";

export default function ContactAdminScreen() {
  const { devotee, isAdmin } = useProfile();

  if (isAdmin) {
    return <AdminInbox />;
  }

  if (!devotee) return null;
  return <AdminMessageThread devoteeId={devotee.id} />;
}

function AdminInbox() {
  const refreshControl = usePullToRefresh();
  const { data: threads, isLoading, error } = useAllThreads();

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>Loading conversations…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={[typography.body, { color: colors.semantic.danger }]}>
          Couldn't load conversations.
        </Text>
      </View>
    );
  }

  return (
    <FlatList
      refreshControl={refreshControl}
      style={styles.list}
      contentContainerStyle={styles.listContent}
      data={threads}
      keyExtractor={(item) => item.devoteeId}
      ListEmptyComponent={
        <View style={styles.centered}>
          <Text style={typography.body}>No devotees have messaged the admin team yet.</Text>
        </View>
      }
      renderItem={({ item }) => <ThreadRow thread={item} />}
    />
  );
}

function ThreadRow({ thread }: { thread: ThreadSummary }) {
  const { data: devotee } = useDevotee(thread.devoteeId);

  return (
    <Link href={{ pathname: "/contact-admin/[devoteeId]", params: { devoteeId: thread.devoteeId } }} asChild>
      <Pressable style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
        <View style={styles.rowHeader}>
          <Text style={styles.rowName}>{devotee ? formatDevoteeDisplayName(devotee) : "…"}</Text>
          <Text style={styles.rowCount}>{thread.messageCount}</Text>
        </View>
        <Text style={styles.rowPreview} numberOfLines={1}>
          {thread.lastMessage.message}
        </Text>
      </Pressable>
    </Link>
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
    backgroundColor: colors.background,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.sm,
    paddingBottom: spacing.huge,
  },
  row: {
    backgroundColor: colors.card,
    borderRadius: radii.md,
    padding: spacing.lg,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  rowPressed: {
    backgroundColor: colors.neutral[100],
  },
  rowHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  rowName: {
    ...typography.bodyMedium,
    color: colors.text,
  },
  rowCount: {
    ...typography.caption,
    color: colors.neutral[400],
  },
  rowPreview: {
    ...typography.caption,
    color: colors.neutral[600],
    marginTop: spacing.xs,
  },
});
