import { Alert, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { Link } from "expo-router";
import { useDeleteService, useServices, useSevaConfirmedCounts, type Service, useCan } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { confirmDestructive } from "../../../utils/confirm";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";

export default function SevaListScreen() {
  const refreshControl = usePullToRefresh();
  const canManage = useCan().can("manage_seva");
  const { data: services, isLoading, error } = useServices();
  const deleteService = useDeleteService();
  // Admins see how many devotees have confirmed for each seva.
  const { data: confirmedCounts } = useSevaConfirmedCounts(canManage);

  const handleDelete = async (service: Service) => {
    const confirmed = await confirmDestructive(
      "Delete this seva?",
      `"${service.title}" will be removed for everyone, along with every application and comment on it. This can't be undone.`,
    );
    if (!confirmed) return;
    deleteService.mutate(service.id, {
      onError: (deleteError) => {
        Alert.alert(
          "Couldn't delete",
          deleteError instanceof Error ? deleteError.message : "Please try again.",
        );
      },
    });
  };

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>Loading seva opportunities…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={[typography.body, { color: colors.semantic.danger }]}>
          Couldn't load services. Pull to refresh once connected.
        </Text>
      </View>
    );
  }

  return (
    <FlatList
      refreshControl={refreshControl}
      style={styles.list}
      contentContainerStyle={styles.listContent}
      data={services}
      keyExtractor={(item) => item.id}
      ListEmptyComponent={
        <View style={styles.centered}>
          <Text style={typography.body}>No seva opportunities posted yet.</Text>
        </View>
      }
      renderItem={({ item }) => (
        <View style={styles.card}>
          <Link href={{ pathname: "/seva/[serviceId]", params: { serviceId: item.id } }} asChild>
            <Pressable style={({ pressed }) => [pressed && styles.cardPressed]}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <View
                  style={[
                    styles.badge,
                    { backgroundColor: item.type === "open" ? colors.saffron[100] : colors.neutral[200] },
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      { color: item.type === "open" ? colors.saffron[700] : colors.neutral[600] },
                    ]}
                  >
                    {item.type === "open" ? "Open" : "Closed"}
                  </Text>
                </View>
              </View>
              {item.description ? <Text style={styles.cardDescription}>{item.description}</Text> : null}
              {item.capacity != null ? (
                <Text style={styles.cardCapacity}>Capacity: {item.capacity}</Text>
              ) : null}
              {canManage ? (
                <Text style={styles.cardConfirmed}>
                  Total Confirmed: {confirmedCounts?.[item.id] ?? 0} user{(confirmedCounts?.[item.id] ?? 0) === 1 ? "" : "s"}
                </Text>
              ) : null}
            </Pressable>
          </Link>
          {canManage ? (
            // Sibling of the Link, not nested inside it — a Pressable nested inside
            // the Link's Pressable would fire both this and the navigation on web
            // (react-native-web click events bubble; RN's touch responder system
            // isn't involved there the way it is on native).
            <Pressable
              style={({ pressed }) => [styles.deleteButton, pressed && styles.deleteButtonPressed]}
              onPress={() => handleDelete(item)}
              disabled={deleteService.isPending}
            >
              <Text style={styles.deleteButtonText}>
                {deleteService.isPending && deleteService.variables === item.id
                  ? "Deleting…"
                  : "Delete seva"}
              </Text>
            </Pressable>
          ) : null}
        </View>
      )}
    />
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
  cardPressed: {
    backgroundColor: colors.neutral[100],
  },
  deleteButton: {
    alignSelf: "flex-start",
    marginTop: spacing.md,
    backgroundColor: "rgba(224, 30, 55, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(224, 30, 55, 0.3)",
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  deleteButtonPressed: {
    backgroundColor: "rgba(224, 30, 55, 0.12)",
    borderColor: colors.semantic.danger,
  },
  deleteButtonText: {
    ...typography.label,
    color: colors.semantic.danger,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardTitle: {
    ...typography.h3,
    color: colors.text,
    flexShrink: 1,
  },
  cardDescription: {
    ...typography.body,
    color: colors.neutral[600],
    marginTop: spacing.xs,
  },
  cardConfirmed: {
    ...typography.bodyMedium,
    color: colors.saffron[700],
    marginTop: spacing.xs,
  },
  cardCapacity: {
    ...typography.caption,
    color: colors.neutral[500],
    marginTop: spacing.sm,
  },
  badge: {
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  badgeText: {
    ...typography.label,
  },
});
