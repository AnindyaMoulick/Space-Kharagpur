import { useMemo, useState } from "react";
import { FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import {
  safeDevoteeName,
  useAllDevoteePermissions,
  useDevotees,
  usePermissionCatalogue,
  useProfile,
  type Devotee,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { ManageDevoteeModal } from "../../components/devotees/ManageDevoteeModal";
import { usePullToRefresh } from "../../hooks/usePullToRefresh";
import { ageFromDateOfBirth } from "../../utils/dateTime";

// Non-admin: name and photo only. Admin: full directory detail (age from DOB,
// gender, email, phone) alongside them. This is a UI-only gate — the
// devotees_select RLS policy already lets any authenticated devotee read
// every column of every row (see supabase/schema.sql), so nothing here is
// actually hiding data from the network, just from the screen.
function devoteeDetailLine(item: Devotee): string | null {
  const gender = item.gender === "male" ? "Prabhu" : item.gender === "female" ? "Mataji" : null;
  const years = ageFromDateOfBirth(item.date_of_birth) ?? item.age;
  const age = years != null ? `${years} yrs` : null;
  const parts = [gender, age, item.mobile?.trim() || null].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(" · ") : null;
}

// Admins also get a Manage button on each row (permissions, admin access,
// make standard, remove/restore) and see removed devotees at the end of the
// list. Managing devotees is admin-only by design, not a grantable
// permission; the database enforces that as well.
export default function DevoteesScreen() {
  const refreshControl = usePullToRefresh();
  const { isAdmin, devotee: me } = useProfile();
  const { data: allDevotees, isLoading, error } = useDevotees();
  const grants = useAllDevoteePermissions(isAdmin);
  const catalogue = usePermissionCatalogue();
  const [managingId, setManagingId] = useState<string | null>(null);

  // Removed devotees: hidden from everyone but admins, who see them last.
  const devotees = useMemo(() => {
    const list = allDevotees ?? [];
    const active = list.filter((d) => !d.removed_at);
    return isAdmin ? [...active, ...list.filter((d) => d.removed_at)] : active;
  }, [allDevotees, isAdmin]);

  const labelFor = (key: string) => catalogue.data?.find((p) => p.key === key)?.label ?? key;
  const managing = managingId ? (devotees.find((d) => d.id === managingId) ?? null) : null;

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
    <>
    <FlatList
      refreshControl={refreshControl}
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
        const removed = Boolean(item.removed_at);
        const held = grants.data?.[item.id] ?? [];
        return (
          <View style={[styles.row, removed && styles.rowRemoved]}>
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
                {removed ? (
                  <View style={styles.removedBadge}>
                    <Text style={styles.removedBadgeText}>Removed</Text>
                  </View>
                ) : item.is_admin ? (
                  <View style={styles.adminBadge}>
                    <Text style={styles.adminBadgeText}>Admin</Text>
                  </View>
                ) : null}
              </View>
              {isAdmin && (
                <>
                  {detailLine ? <Text style={styles.detailText}>{detailLine}</Text> : null}
                  <Text style={styles.detailText}>{item.email}</Text>
                  {!removed && !item.is_admin && held.length > 0 ? (
                    <View style={styles.chips}>
                      {held.map((key) => (
                        <View key={key} style={styles.chip}>
                          <Text style={styles.chipText}>{labelFor(key)}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </>
              )}
            </View>
            {isAdmin ? (
              <Pressable
                onPress={() => setManagingId(item.id)}
                accessibilityRole="button"
                accessibilityLabel={`Manage ${safeDevoteeName(item)}`}
                style={({ pressed }) => [styles.manageButton, pressed && { opacity: 0.6 }]}
              >
                <Text style={styles.manageText}>Manage</Text>
              </Pressable>
            ) : null}
          </View>
        );
      }}
    />
    {isAdmin ? (
      <ManageDevoteeModal
        devotee={managing}
        granted={managing ? (grants.data?.[managing.id] ?? []) : []}
        isSelf={managing?.id === me?.id}
        onClose={() => setManagingId(null)}
      />
    ) : null}
    </>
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
  rowRemoved: { opacity: 0.6 },
  removedBadge: {
    backgroundColor: colors.neutral[100],
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  removedBadgeText: { ...typography.label, color: colors.neutral[600] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: spacing.xs },
  chip: {
    backgroundColor: colors.saffron[50],
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  chipText: { ...typography.caption, color: colors.saffron[700] },
  manageButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.saffron[50],
  },
  manageText: { ...typography.label, color: colors.saffron[700] },
});
