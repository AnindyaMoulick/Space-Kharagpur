import { FlatList, Image, Text, View } from "react-native";
import { StyleSheet } from "react-native";
import { safeDevoteeName, useDevotees, useProfile, type Devotee } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";

// Non-admin: name and photo only. Admin: full directory detail (age,
// gender, email) alongside them. This is a UI-only gate — the
// devotees_select RLS policy already lets any authenticated devotee read
// every column of every row (see supabase/schema.sql), so nothing here is
// actually hiding data from the network, just from the screen.
function devoteeDetailLine(item: Devotee): string | null {
  const gender = item.gender === "male" ? "Prabhu" : item.gender === "female" ? "Mataji" : null;
  const age = item.age != null ? `${item.age} yrs` : null;
  const parts = [gender, age].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(" · ") : null;
}

export default function DevoteesScreen() {
  const { isAdmin } = useProfile();
  const { data: devotees, isLoading, error } = useDevotees();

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

  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={styles.listContent}
      data={devotees}
      keyExtractor={(item) => item.id}
      ListEmptyComponent={
        <View style={styles.centered}>
          <Text style={typography.body}>No devotees registered yet.</Text>
        </View>
      }
      renderItem={({ item }) => {
        const detailLine = isAdmin ? devoteeDetailLine(item) : null;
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
              {isAdmin && (
                <>
                  {detailLine ? <Text style={styles.detailText}>{detailLine}</Text> : null}
                  <Text style={styles.detailText}>{item.email}</Text>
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
    paddingBottom: spacing.huge,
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
