import { useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import {
  useCan,
  useDarshanSchedule,
  useSaveDarshanSchedule,
  type DarshanScheduleEntry,
} from "@space-kharagpur/api";
import { radii, spacing, typography } from "@space-kharagpur/ui";
import { KeyboardAwareScrollView } from "../../../components/keyboard";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";
import { useThemedStyles, useTheme } from "../../../theme/ThemeProvider";
import type { AppTheme } from "../../../theme/themes";
import {
  darshanBannerText,
  formatScheduleTime,
  parseScheduleTime,
  useDarshanStatus,
} from "../../../utils/darshanSchedule";

type DraftRow = { key: string; time: string; label: string; open: boolean };

let draftCounter = 0;
const toDraft = (e: DarshanScheduleEntry): DraftRow => ({
  key: `row-${draftCounter++}`,
  time: formatScheduleTime(e.time),
  label: e.label,
  open: e.open,
});

/**
 * Today's aarti & darshan timetable, with whether darshan is open right now.
 * Admins (manage_darshan) get "Edit Schedule": change times and names,
 * mark each line open or closed, add or remove lines, and save. Everyone's
 * phone picks the change up live.
 */
export default function DarshanScheduleScreen() {
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  const refreshControl = usePullToRefresh();
  const canEdit = useCan().can("manage_darshan");
  const { data: entries, isLoading, error } = useDarshanSchedule();
  const save = useSaveDarshanSchedule();
  const status = useDarshanStatus(entries);
  const banner = darshanBannerText(status, (entries?.length ?? 0) > 0);

  const [draft, setDraft] = useState<DraftRow[] | null>(null);
  const editing = draft !== null;

  const startEditing = () => setDraft((entries ?? []).map(toDraft));
  const updateRow = (key: string, patch: Partial<DraftRow>) =>
    setDraft((rows) => rows?.map((r) => (r.key === key ? { ...r, ...patch } : r)) ?? rows);
  const removeRow = (key: string) => setDraft((rows) => rows?.filter((r) => r.key !== key) ?? rows);
  const addRow = () =>
    setDraft((rows) => [...(rows ?? []), { key: `row-${draftCounter++}`, time: "", label: "", open: true }]);

  const onSave = () => {
    if (!draft) return;
    const parsed: DarshanScheduleEntry[] = [];
    for (const row of draft) {
      const time = parseScheduleTime(row.time);
      if (!time) {
        Alert.alert("Check the time", `"${row.time || "(empty)"}" isn't a time. Use something like 4:30 AM or 16:15.`);
        return;
      }
      if (!row.label.trim()) {
        Alert.alert("Name missing", `Give the ${formatScheduleTime(time)} line a name, e.g. Mangala Aarti.`);
        return;
      }
      parsed.push({ time, label: row.label.trim(), open: row.open });
    }
    save.mutate(parsed, {
      onSuccess: () => setDraft(null),
      onError: (e) => Alert.alert("Couldn't save", e instanceof Error ? e.message : "Please try again."),
    });
  };

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }

  return (
    <KeyboardAwareScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={editing ? undefined : refreshControl}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.statusCard, status.isOpen ? styles.statusOpen : styles.statusClosed]}>
        <Text style={styles.statusTitle}>{banner.title}</Text>
        {banner.pill ? <Text style={styles.statusPill}>{banner.pill}</Text> : null}
      </View>

      {error ? <Text style={styles.error}>{"Couldn't load the schedule. Pull down to try again."}</Text> : null}

      {canEdit && !editing ? (
        <Pressable onPress={startEditing} style={styles.editButton} accessibilityRole="button">
          <Text style={styles.editButtonText}>✎ Edit Schedule</Text>
        </Pressable>
      ) : null}

      {editing ? (
        <View style={styles.list}>
          <Text style={styles.hint}>
            Each line applies from its time onward. Switch on = darshan open (an aarti); off = altar closed.
          </Text>
          {draft.map((row) => (
            <View key={row.key} style={styles.editRow}>
              <TextInput
                value={row.time}
                onChangeText={(time) => updateRow(row.key, { time })}
                placeholder="4:30 AM"
                placeholderTextColor={theme.textSecondary}
                style={[styles.input, styles.timeInput]}
                autoCapitalize="characters"
              />
              <TextInput
                value={row.label}
                onChangeText={(label) => updateRow(row.key, { label })}
                placeholder="Mangala Aarti"
                placeholderTextColor={theme.textSecondary}
                style={[styles.input, styles.labelInput]}
              />
              <Switch
                value={row.open}
                onValueChange={(open) => updateRow(row.key, { open })}
                trackColor={{ true: theme.accent }}
                accessibilityLabel={row.open ? "Darshan open" : "Altar closed"}
              />
              <Pressable onPress={() => removeRow(row.key)} hitSlop={8} accessibilityLabel="Remove this line">
                <Text style={styles.remove}>✕</Text>
              </Pressable>
            </View>
          ))}
          <Pressable onPress={addRow} style={styles.addButton} accessibilityRole="button">
            <Text style={styles.addButtonText}>+ Add time</Text>
          </Pressable>
          <View style={styles.actions}>
            <Pressable onPress={() => setDraft(null)} style={[styles.actionButton, styles.cancel]}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={onSave}
              disabled={save.isPending}
              style={[styles.actionButton, styles.saveButton, save.isPending && styles.disabled]}
            >
              <Text style={styles.saveText}>{save.isPending ? "Saving…" : "Save"}</Text>
            </Pressable>
          </View>
        </View>
      ) : (entries ?? []).length === 0 ? (
        <Text style={styles.empty}>{"Today's timings will appear here."}</Text>
      ) : (
        <View style={styles.list}>
          {(entries ?? []).map((e, i) => {
            const isCurrent = status.current === e;
            return (
              <View key={`${e.time}-${i}`} style={[styles.row, isCurrent && styles.rowCurrent]}>
                <Text style={[styles.time, isCurrent && styles.textCurrent]}>{formatScheduleTime(e.time)}</Text>
                <Text style={[styles.label, !e.open && styles.labelClosed, isCurrent && styles.textCurrent]}>
                  {e.label}
                </Text>
                {isCurrent ? <Text style={styles.nowTag}>NOW</Text> : null}
              </View>
            );
          })}
        </View>
      )}
    </KeyboardAwareScrollView>
  );
}

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xl * 2 },
    centered: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: t.background },
    statusCard: { borderRadius: radii.lg, padding: spacing.lg, gap: spacing.xs, alignItems: "center" },
    statusOpen: { backgroundColor: t.accentSoft },
    statusClosed: { backgroundColor: t.surfaceMuted },
    statusTitle: { ...typography.h3, color: t.text, textAlign: "center" },
    statusPill: { ...typography.body, color: t.textSecondary, textAlign: "center" },
    error: { ...typography.body, color: t.danger },
    editButton: {
      alignSelf: "flex-end",
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: t.accent,
    },
    editButtonText: { ...typography.bodyMedium, color: t.accent },
    list: {
      backgroundColor: t.surface,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: t.divider,
      padding: spacing.md,
      gap: spacing.xs,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.sm,
      borderRadius: radii.md,
    },
    rowCurrent: { backgroundColor: t.accentSoft },
    time: { ...typography.bodyMedium, color: t.text, width: 84 },
    label: { ...typography.body, color: t.text, flex: 1 },
    labelClosed: { color: t.textSecondary, fontStyle: "italic" },
    textCurrent: { color: t.accent },
    nowTag: { ...typography.caption, color: t.accent, fontWeight: "700" },
    empty: { ...typography.body, color: t.textSecondary, textAlign: "center" },
    hint: { ...typography.caption, color: t.textSecondary, marginBottom: spacing.xs },
    editRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    input: {
      ...typography.body,
      color: t.text,
      borderWidth: 1,
      borderColor: t.divider,
      borderRadius: radii.md,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      backgroundColor: t.background,
    },
    timeInput: { width: 92 },
    labelInput: { flex: 1 },
    remove: { ...typography.bodyMedium, color: t.danger, paddingHorizontal: spacing.xs },
    addButton: { alignSelf: "flex-start", paddingVertical: spacing.sm },
    addButtonText: { ...typography.bodyMedium, color: t.accent },
    actions: { flexDirection: "row", gap: spacing.md, marginTop: spacing.sm },
    actionButton: { flex: 1, paddingVertical: spacing.md, borderRadius: radii.md, alignItems: "center" },
    cancel: { borderWidth: 1, borderColor: t.divider },
    cancelText: { ...typography.bodyMedium, color: t.text },
    saveButton: { backgroundColor: t.button },
    saveText: { ...typography.bodyMedium, color: t.buttonText },
    disabled: { opacity: 0.6 },
  });
