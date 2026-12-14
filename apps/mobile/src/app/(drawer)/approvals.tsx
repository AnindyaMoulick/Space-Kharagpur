import { useMemo } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import {
  formatDevoteeDisplayName,
  useDevotee,
  usePendingVolunteers,
  useServices,
  useUpdateVolunteerStatus,
  type Service,
  type ServiceVolunteer,
  useCan,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { usePullToRefresh } from "../../hooks/usePullToRefresh";

export default function ApprovalsScreen() {
  const refreshControl = usePullToRefresh();
  const canManage = useCan().can("manage_seva");
  const { data: pending, isLoading, error } = usePendingVolunteers();
  const { data: services } = useServices();

  const serviceById = useMemo(() => {
    const map = new Map<string, Service>();
    for (const service of services ?? []) map.set(service.id, service);
    return map;
  }, [services]);

  // The drawer already hides this screen's menu item for non-admins (see
  // (drawer)/_layout.tsx), but the route itself is still reachable by
  // typing the URL directly — this is web, so that's not hypothetical.
  if (!canManage) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>You don’t have permission to view approvals.</Text>
      </View>
    );
  }

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>Loading pending applications…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={[typography.body, { color: colors.semantic.danger }]}>
          Couldn't load pending applications.
        </Text>
      </View>
    );
  }

  return (
    <FlatList
      refreshControl={refreshControl}
      style={styles.list}
      contentContainerStyle={styles.listContent}
      data={pending}
      keyExtractor={(item) => item.id}
      ListEmptyComponent={
        <View style={styles.centered}>
          <Text style={typography.body}>No pending applications right now.</Text>
        </View>
      }
      renderItem={({ item }) => <ApprovalRow row={item} service={serviceById.get(item.service_id)} />}
    />
  );
}

function ApprovalRow({ row, service }: { row: ServiceVolunteer; service: Service | undefined }) {
  const { data: devotee } = useDevotee(row.devotee_id);
  const updateStatus = useUpdateVolunteerStatus();

  const overCapacity = service?.capacity != null;

  return (
    <View style={styles.card}>
      <Text style={styles.applicantName}>{devotee ? formatDevoteeDisplayName(devotee) : "Loading…"}</Text>
      <Text style={styles.serviceTitle}>{service?.title ?? "Unknown service"}</Text>
      {overCapacity ? (
        <Text style={styles.capacityWarning}>
          Capacity {service?.capacity} — this is a soft limit, approving is always allowed.
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Pressable
          style={({ pressed }) => [styles.actionButton, styles.approveButton, pressed && styles.pressed]}
          onPress={() => updateStatus.mutate({ id: row.id, status: "confirmed" })}
          disabled={updateStatus.isPending}
        >
          <Text style={styles.approveButtonText}>Approve</Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.actionButton, styles.rejectButton, pressed && styles.pressed]}
          onPress={() => updateStatus.mutate({ id: row.id, status: "rejected" })}
          disabled={updateStatus.isPending}
        >
          <Text style={styles.rejectButtonText}>Reject</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
    backgroundColor: colors.neutral[50],
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.huge,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  card: {
    backgroundColor: colors.neutral[0],
    borderRadius: radii.md,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  applicantName: {
    ...typography.h3,
    color: colors.text,
  },
  serviceTitle: {
    ...typography.body,
    color: colors.neutral[600],
    marginTop: spacing.xs,
  },
  capacityWarning: {
    ...typography.caption,
    color: colors.semantic.warning,
    marginTop: spacing.sm,
  },
  actions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  actionButton: {
    flex: 1,
    borderRadius: radii.md,
    paddingVertical: spacing.sm,
    alignItems: "center",
  },
  pressed: {
    opacity: 0.8,
  },
  approveButton: {
    backgroundColor: colors.saffron[500],
  },
  approveButtonText: {
    ...typography.bodyMedium,
    color: colors.neutral[0],
  },
  rejectButton: {
    borderWidth: 1,
    borderColor: colors.semantic.danger,
  },
  rejectButtonText: {
    ...typography.bodyMedium,
    color: colors.semantic.danger,
  },
});
