import { useMemo, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { ActivityIndicator, FlatList, Linking, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import {
  useCan,
  useDailySevaReport,
  useSevaReport,
  type SevaParticipant,
  type SevaReportItem,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";

type Kind = "seva" | "daily";
type DateMode = "today" | "day" | "all";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Local "YYYY-MM-DD". */
function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function shiftDay(day: string, delta: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return isoDay(new Date(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + delta));
}
function prettyDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS[(m ?? 1) - 1]} ${y}`;
}
function prettyDateTime(iso: string): string {
  const d = new Date(iso);
  const h = d.getHours();
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}
function prettyTime(time: string | null): string {
  if (!time) return "";
  const [h = 0, m = 0] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}

/**
 * Admin report: how many devotees took each Seva and Daily Seva, and who.
 * Tap a seva to see its people (name, phone, email, when confirmed).
 *
 * Date filter: for Daily Seva it picks the slot's day; for Seva (which has
 * no day of its own) it counts confirmations made on that day.
 */
export default function SevaReportScreen() {
  const canManage = useCan().can("manage_seva");
  const refreshControl = usePullToRefresh();
  const today = isoDay(new Date());
  const params = useLocalSearchParams<{ kind?: string }>();
  const [kind, setKind] = useState<Kind>(params.kind === "seva" ? "seva" : "daily");
  const [mode, setMode] = useState<DateMode>("today");
  const [day, setDay] = useState(today);
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  const filterDay = mode === "all" ? null : mode === "today" ? today : day;
  const seva = useSevaReport(canManage && kind === "seva");
  const daily = useDailySevaReport(filterDay, canManage && kind === "daily");
  const active = kind === "seva" ? seva : daily;

  const items = useMemo(() => {
    let list = active.data ?? [];
    if (kind === "seva" && filterDay) {
      list = list
        .map((s) => ({ ...s, participants: s.participants.filter((p) => isoDay(new Date(p.confirmedAt)) === filterDay) }))
        .filter((s) => s.participants.length > 0);
    }
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.participants.some((p) => [p.name, p.email, p.mobile].some((v) => v?.toLowerCase().includes(q))),
      );
    }
    return list;
  }, [active.data, kind, filterDay, search]);

  const totalPeople = items.reduce((n, s) => n + s.participants.length, 0);

  if (!canManage) {
    return (
      <View style={styles.centered}>
        <Text style={styles.muted}>Only seva admins can see this report.</Text>
      </View>
    );
  }

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={refreshControl}
      keyboardShouldPersistTaps="handled"
      data={items}
      keyExtractor={(s) => s.id}
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.segment}>
            {(
              [
                ["daily", "Daily Seva"],
                ["seva", "Seva"],
              ] as const
            ).map(([k, label]) => (
              <Pressable
                key={k}
                onPress={() => {
                  setKind(k);
                  setExpanded(null);
                }}
                style={[styles.segmentItem, kind === k && styles.segmentActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: kind === k }}
              >
                <Text style={[styles.segmentText, kind === k && styles.segmentTextActive]}>{label}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.chips}>
            {(
              [
                ["today", "Today"],
                ["day", "Pick date"],
                ["all", "All time"],
              ] as const
            ).map(([m, label]) => (
              <Pressable key={m} onPress={() => setMode(m)} style={[styles.chip, mode === m && styles.chipActive]}>
                <Text style={[styles.chipText, mode === m && styles.chipTextActive]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          {mode === "day" ? (
            <View style={styles.dayStepper}>
              <Pressable onPress={() => setDay((d) => shiftDay(d, -1))} hitSlop={10} accessibilityLabel="Previous day">
                <Text style={styles.stepArrow}>‹</Text>
              </Pressable>
              <Text style={styles.dayText}>{prettyDay(day)}</Text>
              <Pressable onPress={() => setDay((d) => shiftDay(d, 1))} hitSlop={10} accessibilityLabel="Next day">
                <Text style={styles.stepArrow}>›</Text>
              </Pressable>
            </View>
          ) : null}
          {kind === "seva" && mode !== "all" ? (
            <Text style={styles.hint}>Showing confirmations made on this day.</Text>
          ) : null}

          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search seva or devotee name, phone, email"
            placeholderTextColor={colors.neutral[400]}
            style={styles.search}
            autoCorrect={false}
          />

          <Text style={styles.summary}>
            {items.length} {kind === "seva" ? "seva" : "slot"}
            {items.length === 1 ? "" : "s"} · {totalPeople} confirmed devotee{totalPeople === 1 ? "" : "s"}
          </Text>
        </View>
      }
      ListEmptyComponent={
        active.isLoading ? (
          <ActivityIndicator color={colors.saffron[500]} style={{ marginTop: spacing.xl }} />
        ) : active.error ? (
          <Text style={styles.error}>{"Couldn't load the report. Pull down to try again."}</Text>
        ) : (
          <Text style={styles.muted}>Nothing for this filter.</Text>
        )
      }
      renderItem={({ item }) => (
        <ReportCard
          item={item}
          expanded={expanded === item.id}
          onToggle={() => setExpanded((e) => (e === item.id ? null : item.id))}
        />
      )}
    />
  );
}

function ReportCard({ item, expanded, onToggle }: { item: SevaReportItem; expanded: boolean; onToggle: () => void }) {
  const count = item.participants.length;
  const meta =
    item.kind === "daily_seva"
      ? `${item.date ? prettyDay(item.date) : ""} · ${prettyTime(item.startTime)}–${prettyTime(item.endTime)}`
      : null;
  const capacity =
    item.capacity != null
      ? ` of ${item.capacity}${item.offlineBooked ? ` (+${item.offlineBooked} booked offline)` : ""}`
      : "";
  return (
    <View style={styles.card}>
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded }}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>{item.title}</Text>
          <Text style={styles.chevron}>{expanded ? "▾" : "▸"}</Text>
        </View>
        {meta ? <Text style={styles.meta}>{meta}</Text> : null}
        <Text style={styles.count}>
          Total Confirmed: {count} user{count === 1 ? "" : "s"}
          <Text style={styles.meta}>{capacity}</Text>
        </Text>
      </Pressable>
      {expanded ? (
        count === 0 ? (
          <Text style={styles.muted}>No one has taken this seva yet.</Text>
        ) : (
          <View style={styles.people}>
            {item.participants.map((p, i) => (
              <PersonRow key={p.id} person={p} index={i} />
            ))}
          </View>
        )
      ) : null}
    </View>
  );
}

function PersonRow({ person, index }: { person: SevaParticipant; index: number }) {
  return (
    <View style={[styles.person, index > 0 && styles.personDivider]}>
      <Text style={styles.personName}>{person.name}</Text>
      <View style={styles.contacts}>
        {person.mobile ? (
          <Pressable onPress={() => Linking.openURL(`tel:${person.mobile}`)} hitSlop={6}>
            <Text style={styles.link}>📞 {person.mobile}</Text>
          </Pressable>
        ) : null}
        {person.email ? (
          <Pressable onPress={() => Linking.openURL(`mailto:${person.email}`)} hitSlop={6}>
            <Text style={styles.link}>✉️ {person.email}</Text>
          </Pressable>
        ) : null}
      </View>
      <Text style={styles.meta}>Confirmed {prettyDateTime(person.confirmedAt)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.neutral[50] },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.huge },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl },
  header: { gap: spacing.md },
  segment: {
    flexDirection: "row",
    backgroundColor: colors.neutral[100],
    borderRadius: radii.md,
    padding: 3,
  },
  segmentItem: { flex: 1, paddingVertical: spacing.sm, borderRadius: radii.sm, alignItems: "center" },
  segmentActive: { backgroundColor: colors.neutral[0] },
  segmentText: { ...typography.bodyMedium, color: colors.neutral[600] },
  segmentTextActive: { color: colors.saffron[700] },
  chips: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.neutral[300],
    backgroundColor: colors.neutral[0],
  },
  chipActive: { backgroundColor: colors.saffron[500], borderColor: colors.saffron[500] },
  chipText: { ...typography.caption, color: colors.neutral[700] },
  chipTextActive: { color: colors.neutral[0] },
  dayStepper: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.lg },
  stepArrow: { fontSize: 28, color: colors.saffron[700], paddingHorizontal: spacing.sm },
  dayText: { ...typography.bodyMedium, color: colors.text, minWidth: 120, textAlign: "center" },
  hint: { ...typography.caption, color: colors.neutral[500] },
  search: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.neutral[0],
    borderWidth: 1,
    borderColor: colors.neutral[200],
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  summary: { ...typography.caption, color: colors.neutral[600] },
  card: {
    backgroundColor: colors.neutral[0],
    borderRadius: radii.md,
    padding: spacing.lg,
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  cardHeader: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  cardTitle: { ...typography.bodyMedium, color: colors.text, flex: 1 },
  chevron: { ...typography.body, color: colors.neutral[500] },
  meta: { ...typography.caption, color: colors.neutral[500] },
  count: { ...typography.body, color: colors.saffron[700], marginTop: spacing.xs },
  people: { marginTop: spacing.sm },
  person: { paddingVertical: spacing.sm, gap: 2 },
  personDivider: { borderTopWidth: 1, borderTopColor: colors.neutral[100] },
  personName: { ...typography.bodyMedium, color: colors.text },
  contacts: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.md, rowGap: 2 },
  link: { ...typography.caption, color: colors.saffron[700] },
  muted: { ...typography.body, color: colors.neutral[500], textAlign: "center", marginTop: spacing.md },
  error: { ...typography.body, color: colors.semantic.danger, textAlign: "center", marginTop: spacing.md },
});
