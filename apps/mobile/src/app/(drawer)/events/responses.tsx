import { useMemo, useState } from "react";
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { useCan, useForm, useFormResponses, type FormResponse } from "@space-kharagpur/api";
import { colors, fontFamily, radii, spacing, typography } from "@space-kharagpur/ui";
import { Button, Centered, Input, Segmented, StatusPill } from "../../../components/forms/ui";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";
import { buildCsv, csvFileName, responseColumns, saveCsv, type ResponseColumn } from "../../../utils/formResponsesCsv";

type ViewMode = "cards" | "table";
const VIEW_OPTIONS = [
  { value: "cards" as const, label: "Cards" },
  { value: "table" as const, label: "Table" },
];
const COLUMN_WIDTH = 170;
/** The At a glance label for registrations with no category. */
const NOT_GIVEN = "Not given";

/**
 * Admin response viewer for one form: every submission, newest first, as
 * expandable cards or a scrollable table, with search and a CSV download
 * that opens in Google Sheets or Excel.
 */
export default function FormResponsesScreen() {
  const params = useLocalSearchParams<{ formId: string; category?: string }>();
  const formId = params.formId;
  const { can, canAny } = useCan();
  const allowed = canAny(["manage_events", "view_event_reports"]) || can("manage_events");
  const form = useForm(allowed ? formId : undefined);
  const responses = useFormResponses(form.data);
  const refreshControl = usePullToRefresh();
  const [view, setView] = useState<ViewMode>("cards");
  const [search, setSearch] = useState("");
  // Opened from a category in the event's At a glance: only that category's
  // valid registrations, until "Show all".
  const [category, setCategory] = useState<string | null>(params.category ?? null);
  const [downloading, setDownloading] = useState(false);

  const columns = useMemo(() => (form.data ? responseColumns(form.data) : []), [form.data]);
  const all = useMemo(() => responses.data ?? [], [responses.data]);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const inCategory =
      category == null
        ? all
        : all.filter(
            (r) =>
              r.status === "valid" &&
              (category === NOT_GIVEN ? !r.standard.position : r.standard.position === category),
          );
    if (!q) return inCategory;
    return inCategory.filter((r) => columns.some((c) => c.value(r).toLowerCase().includes(q)));
  }, [all, columns, search, category]);
  const filtered = Boolean(search.trim()) || category != null;

  if (!allowed) return <Centered><Text style={styles.muted}>Only form admins can see responses.</Text></Centered>;
  if (form.isLoading) return <Centered><Text style={styles.muted}>Loading…</Text></Centered>;
  if (!form.data) return <Centered><Text style={styles.muted}>{"Couldn't open this form."}</Text></Centered>;

  const title = form.data.title;
  const download = async () => {
    if (rows.length === 0) {
      Alert.alert("No responses", "There's nothing to download yet.");
      return;
    }
    setDownloading(true);
    try {
      const name = csvFileName(title);
      const result = await saveCsv(name, buildCsv(columns, rows));
      if (result === "saved") Alert.alert("Downloaded", `${name} saved. Open it in Google Sheets or Excel.`);
    } catch (e) {
      Alert.alert("Couldn't save the CSV", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  const header = (
    <View style={styles.header}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.count}>
        {all.length} Response{all.length === 1 ? "" : "s"}
        {filtered ? ` · ${rows.length} shown` : ""}
      </Text>
      {category != null ? (
        <View style={styles.filterRow}>
          <Text style={styles.filterText}>Category: {category}</Text>
          <Pressable onPress={() => setCategory(null)} accessibilityRole="button" hitSlop={8}>
            <Text style={styles.filterClear}>Show all</Text>
          </Pressable>
        </View>
      ) : null}
      <Button title={downloading ? "Preparing…" : "⬇ Download CSV"} onPress={download} disabled={downloading} />
      <Input value={search} onChangeText={setSearch} placeholder="Search name, email, phone or any answer" autoCorrect={false} />
      <Segmented value={view} options={VIEW_OPTIONS} onChange={setView} />
      {form.data.kind === "registration" ? (
        <Text style={styles.servedNote}>Green name ✓ = prasad check-in done</Text>
      ) : null}
      {filtered && rows.length !== all.length ? (
        <Text style={styles.muted}>The download includes only the responses shown.</Text>
      ) : null}
    </View>
  );

  const empty = responses.isLoading ? (
    <Text style={styles.muted}>Loading responses…</Text>
  ) : responses.error ? (
    <Text style={styles.error}>{"Couldn't load responses. Pull down to try again."}</Text>
  ) : (
    <Text style={styles.muted}>{all.length === 0 ? "No responses yet." : category != null && !search.trim() ? "No valid registrations in this category." : "No response matches your search."}</Text>
  );

  return (
    <>
      <Stack.Screen options={{ title: "Responses" }} />
      {view === "cards" ? (
        <FlatList
          style={styles.screen}
          contentContainerStyle={styles.content}
          refreshControl={refreshControl}
          keyboardShouldPersistTaps="handled"
          data={rows}
          keyExtractor={(r) => r.id}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          renderItem={({ item }) => <ResponseCard response={item} columns={columns} />}
        />
      ) : (
        <ScrollView
          style={styles.screen}
          contentContainerStyle={styles.content}
          refreshControl={refreshControl}
          keyboardShouldPersistTaps="handled"
        >
          {header}
          {rows.length === 0 ? empty : <ResponseTable rows={rows} columns={columns} />}
        </ScrollView>
      )}
    </>
  );
}

function ResponseCard({ response, columns }: { response: FormResponse; columns: ResponseColumn[] }) {
  const [open, setOpen] = useState(false);
  const [submitted, name, contact, ...rest] = columns;
  return (
    <Pressable style={styles.card} onPress={() => setOpen((o) => !o)} accessibilityState={{ expanded: open }}>
      <View style={styles.cardTop}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.cardName, response.prasadServed && styles.served]}>
            {(name && name.value(response)) || "Anonymous"}
          </Text>
          {response.prasadServed ? <Text style={styles.servedNote}>✓ Prasad given</Text> : null}
          {contact && contact.value(response) ? <Text style={styles.meta}>{contact.value(response)}</Text> : null}
          {submitted ? <Text style={styles.meta}>{submitted.value(response)}</Text> : null}
        </View>
        {response.status === "duplicate" ? <StatusPill label="Duplicate" tone="warn" /> : null}
        <Text style={styles.chevron}>{open ? "▾" : "▸"}</Text>
      </View>
      {open ? (
        <View style={styles.answers}>
          {rest.map((c) => (
            <View key={c.key} style={styles.answerRow}>
              <Text style={styles.answerLabel}>{c.label}</Text>
              <Text style={styles.answerValue}>{c.value(response) || "—"}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}

function ResponseTable({ rows, columns }: { rows: FormResponse[]; columns: ResponseColumn[] }) {
  return (
    <ScrollView horizontal style={styles.table} showsHorizontalScrollIndicator>
      <View>
        <View style={[styles.tr, styles.thead]}>
          {columns.map((c) => (
            <Text key={c.key} style={[styles.td, styles.th]} numberOfLines={2}>
              {c.label}
            </Text>
          ))}
        </View>
        {rows.map((r, i) => (
          <View key={r.id} style={[styles.tr, i % 2 === 1 && styles.trAlt]}>
            {columns.map((c) => (
              <Text
                key={c.key}
                style={[styles.td, c.key === "name" && r.prasadServed && [styles.served, styles.servedCell]]}
                numberOfLines={4}
              >
                {c.key === "name" && r.prasadServed ? `✓ ${c.value(r)}` : c.value(r)}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.huge },
  header: { gap: spacing.sm },
  // Prasad check-in done: the name turns green (cards and table).
  served: { color: "#1E6B34" },
  servedCell: { fontFamily: fontFamily.semiBold, backgroundColor: "#DFF5E3" },
  servedNote: { ...typography.caption, color: "#1E6B34", fontFamily: fontFamily.semiBold },
  filterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.saffron[50],
  },
  filterText: { ...typography.bodyMedium, color: colors.text, flexShrink: 1 },
  filterClear: { ...typography.label, color: colors.saffron[700] },
  title: { ...typography.h3, color: colors.text },
  count: { ...typography.bodyMedium, color: colors.saffron[700] },
  muted: { ...typography.body, color: colors.neutral[500], textAlign: "center", marginTop: spacing.md },
  error: { ...typography.body, color: colors.semantic.danger, textAlign: "center", marginTop: spacing.md },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  cardName: { ...typography.bodyMedium, color: colors.text },
  meta: { ...typography.caption, color: colors.neutral[600] },
  chevron: { ...typography.body, color: colors.neutral[500] },
  answers: { marginTop: spacing.sm, gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.neutral[100], paddingTop: spacing.sm },
  answerRow: { gap: 2 },
  answerLabel: { ...typography.caption, color: colors.neutral[500] },
  answerValue: { ...typography.body, color: colors.text },
  table: { borderWidth: 1, borderColor: colors.neutral[200], borderRadius: radii.md, backgroundColor: colors.card },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.neutral[100] },
  trAlt: { backgroundColor: colors.neutral[50] },
  thead: { backgroundColor: colors.neutral[100] },
  td: { ...typography.caption, color: colors.text, width: COLUMN_WIDTH, padding: spacing.sm },
  th: { fontWeight: "700", color: colors.neutral[700] },
});
