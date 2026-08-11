import { FlatList, Image, Text, View } from "react-native";
import { StyleSheet } from "react-native";
import {
  safeDevoteeName,
  useDevotees,
  useDevoteesWithContacts,
  useProfile,
  type Devotee,
  type DirectoryDevotee,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";

// Non-admin: name and photo only. Admin: full directory detail (age,
// gender, email) alongside them. The gate is server-side now — a non-admin
// fetches the `devotee_directory` view, which has no contact columns at
// all, while an admin fetches admin_devotee_directory(), which checks
// is_admin() before returning anything. The `isAdmin` checks below only
// decide which request to make and what to lay out; they are no longer
// what keeps the data off the wire.
function devoteeDetailLine(item: Devotee): string | null {
  const gender = item.gender === "male" ? "Prabhu" : item.gender === "female" ? "Mataji" : null;
  const age = item.age != null ? `${item.age} yrs` : null;
  const parts = [gender, age].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(" · ") : null;
}

export default function DevoteesScreen() {
  const { isAdmin } = useProfile();
  const directory = useDevotees();
  const adminDirectory = useDevoteesWithContacts(isAdmin);

  const { data: devotees, isLoading, error } = isAdmin ? adminDirectory : directory;

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>Loading devotees…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={[typography.body, { color: colors.semantic.danger }]}>
          Couldn't load the devotee directory.
        </Text>
      </View>
    );
  }

  // The two hooks return different shapes (contact columns only exist on
  // the admin one), so widen to the union the list actually renders.
  const rows: Array<Devotee | DirectoryDevotee> = devotees ?? [];

  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={styles.listContent}
      data={rows}
      keyExtractor={(item) => item.id}
      ListEmptyComponent={
        <View style={styles.centered}>
          <Text style={typography.body}>No devotees registered yet.</Text>
        </View>
      }
      renderItem={({ item }) => {
        const withContacts = "email" in item ? item : null;
        const detailLine = withContacts ? devoteeDetailLine(withContacts) : null;
        return (
          <View style={styles.row}>
            {item.avatar_url ? (
              <Image source={{ uri: item.avatar_url }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder]}>
                <Text style={styles.avatarPlaceholderText}>
                  {safeDevoteeName(item).trim().charAt(0).toUpperCase() || "?"}
                </Text>
              </View>
            )}
            <View style={styles.info}>
              <View style={styles.nameRow}>
                <Text style={styles.name}>{safeDevoteeName(item)}</Text>
                {item.is_admin && (
                  <View style={styles.adminBadge}>
                    <Text style={styles.adminBadgeText}>Admin</Text>
                  </View>
                )}
              </View>
              {withContacts && (
                <>
                  {detailLine ? <Text style={styles.detailText}>{detailLine}</Text> : null}
                  <Text style={styles.detailText}>{withContacts.email}</Text>
                </>
              )}
            </View>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
    backgroundColor: colors.background,
  },
  listContent: {
    padding: spacing.lg,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    gap: spacing.md,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.neutral[200],
  },
  avatarPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
  },
  avatarPlaceholderText: {
    ...typography.h3,
    color: colors.neutral[500],
  },
  info: {
    flex: 1,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  name: {
    ...typography.bodyMedium,
    color: colors.text,
  },
  detailText: {
    ...typography.caption,
    color: colors.neutral[500],
    marginTop: 2,
  },
  adminBadge: {
    backgroundColor: colors.gold[200],
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  adminBadgeText: {
    ...typography.label,
    color: colors.gold[800],
  },
});
