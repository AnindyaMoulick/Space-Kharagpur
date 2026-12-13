import { useMemo, useState } from "react";
import { Alert, FlatList, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { splitPrograms, useDeleteProgram, usePrograms, useProfile, type Program } from "@space-kharagpur/api";
import { radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { useThemedStyles } from "../../../theme/ThemeProvider";
import type { AppTheme } from "../../../theme/themes";
import { AdminMenuButton, TabSwitch } from "../../../components/homeContent/listParts";
import { formatDateLabel } from "../../../components/homeContent/formParts";
import { programTime, WEEKDAY_NAMES } from "../../../components/home/ProgramsSection";
import { confirmDestructive } from "../../../utils/confirm";

type Tab = "weekly" | "upcoming" | "past";
const TABS = [
  { key: "weekly", label: "Weekly" },
  { key: "upcoming", label: "Upcoming" },
  { key: "past", label: "Past" },
] as const;

/** See All for Program Information: weekly programs, one-date upcoming, past. */
export default function ProgramsScreen() {
  const styles = useThemedStyles(makeStyles);
  const { isAdmin } = useProfile();
  const { data, isLoading, error, refetch, isRefetching } = usePrograms();
  const remove = useDeleteProgram();
  const [tab, setTab] = useState<Tab>("weekly");
  const lists = useMemo(() => splitPrograms(data ?? []), [data]);
  const items = lists[tab];

  const onDelete = async (program: Program) => {
    const ok = await confirmDestructive("Delete program?", "It will be removed for everyone. This can't be undone.");
    if (!ok) return;
    remove.mutate(program, {
      onError: (e) => Alert.alert("Couldn't delete", e instanceof Error ? e.message : String(e)),
    });
  };

  return (
    <View style={styles.screen}>
      <TabSwitch value={tab} tabs={TABS} onChange={setTab} />
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshing={isRefetching}
        onRefresh={refetch}
        ListEmptyComponent={
          isLoading ? null : (
            <Text style={styles.empty}>
              {error
                ? "Couldn't load programs. Pull down to try again."
                : tab === "weekly"
                  ? isAdmin
                    ? "No weekly programs – tap + on the home screen to add one."
                    : "No weekly programs."
                  : tab === "upcoming"
                    ? "No upcoming programs."
                    : "No past programs."}
            </Text>
          )
        }
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.when}>
                {item.weekday !== null
                  ? `Every ${WEEKDAY_NAMES[item.weekday]}`
                  : formatDateLabel(item.program_date as string)}
              </Text>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.meta}>
                {programTime(item)}
                {item.venue ? ` · ${item.venue}` : ""}
              </Text>
              {item.details ? <Text style={styles.details}>{item.details}</Text> : null}
            </View>
            {isAdmin ? (
              <AdminMenuButton
                label={item.title}
                onEdit={() => router.push({ pathname: "/programs/edit", params: { id: item.id } })}
                onDelete={() => onDelete(item)}
              />
            ) : null}
          </View>
        )}
      />
    </View>
  );
}

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: t.background,
    },
    list: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.xxl,
      gap: spacing.md,
    },
    row: {
      flexDirection: "row",
      alignItems: "flex-start",
      backgroundColor: t.surface,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: t.divider,
      padding: spacing.lg,
      ...shadows.card,
    },
    rowText: {
      flex: 1,
      gap: 2,
    },
    when: {
      ...typography.label,
      color: t.accent,
    },
    title: {
      ...typography.cardTitle,
      color: t.text,
    },
    meta: {
      ...typography.caption,
      color: t.textSecondary,
    },
    details: {
      ...typography.body,
      color: t.text,
      marginTop: spacing.xs,
    },
    empty: {
      ...typography.body,
      color: t.textSecondary,
      textAlign: "center",
      marginTop: spacing.xxl,
    },
  });
