import { Link, Stack } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useCan, useYatraCounts, useYatras, type Yatra } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";
import {
  Empty,
  isPastYatra,
  Pill,
  rupees,
  SectionTitle,
  STATUS_LABEL,
  STATUS_TONE,
  dateRange,
  yatraStyles,
} from "../../../components/yatra/shared";

export default function YatraListScreen() {
  const refreshControl = usePullToRefresh();
  const { data: yatras, isLoading, error } = useYatras();
  const { data: counts } = useYatraCounts();
  const isYatraAdmin = useCan().can("manage_yatras");

  const all = yatras ?? [];
  // Upcoming: soonest first. Past: most recent first.
  const upcoming = all.filter((y) => !isPastYatra(y)).sort((a, b) => (a.start_date ?? "9").localeCompare(b.start_date ?? "9"));
  const past = all.filter(isPastYatra);

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: isYatraAdmin
            ? () => (
                <Link href="/yatras/edit" asChild>
                  <Pressable accessibilityRole="button" accessibilityLabel="New yatra" style={styles.addButton}>
                    <Text style={styles.addButtonText}>+</Text>
                  </Pressable>
                </Link>
              )
            : undefined,
        }}
      />
      <ScrollView style={yatraStyles.screen} contentContainerStyle={yatraStyles.content} refreshControl={refreshControl}>
        {isLoading ? <Empty>Loading yatras…</Empty> : null}
        {error ? <Empty>Couldn{"\u2019"}t load yatras.</Empty> : null}
        {!isLoading && !error && !all.length ? (
          <Empty>{isYatraAdmin ? "No yatras yet. Tap + to create one." : "No yatras posted yet."}</Empty>
        ) : null}

        {upcoming.length ? <SectionTitle>Upcoming</SectionTitle> : null}
        {upcoming.map((y) => (
          <YatraCard key={y.id} yatra={y} count={counts?.[y.id] ?? 0} isAdmin={isYatraAdmin} />
        ))}

        {past.length ? <SectionTitle>Past</SectionTitle> : null}
        {past.map((y) => (
          <YatraCard key={y.id} yatra={y} count={counts?.[y.id] ?? 0} isAdmin={isYatraAdmin} />
        ))}
      </ScrollView>
    </>
  );
}

function YatraCard({ yatra, count, isAdmin }: { yatra: Yatra; count: number; isAdmin: boolean }) {
  const canRegister = yatra.status === "open" && !isPastYatra(yatra);
  return (
    <View style={yatraStyles.card}>
      <View style={styles.titleRow}>
        <Text style={[yatraStyles.cardTitle, { flex: 1 }]}>{yatra.name}</Text>
        <Pill label={STATUS_LABEL[yatra.status]} tone={STATUS_TONE[yatra.status]} />
      </View>
      {yatra.place ? <Text style={yatraStyles.body}>📍 {yatra.place}</Text> : null}
      <Text style={yatraStyles.body}>🗓️ {dateRange(yatra.start_date, yatra.end_date)}</Text>
      <Text style={yatraStyles.muted}>
        {rupees(yatra.fee_per_person)} per person · {count} registered
      </Text>
      {yatra.notes ? <Text style={[yatraStyles.muted, { marginTop: spacing.xs }]}>{yatra.notes}</Text> : null}

      <View style={styles.actions}>
        {canRegister ? (
          <Link href={{ pathname: "/yatras/register", params: { yatraId: yatra.id } }} asChild>
            <Pressable style={styles.primaryAction}>
              <Text style={styles.primaryActionText}>Register</Text>
            </Pressable>
          </Link>
        ) : null}
        {isAdmin ? (
          <>
            <Link href={{ pathname: "/yatras/registrations", params: { yatraId: yatra.id } }} asChild>
              <Pressable style={yatraStyles.smallButton}>
                <Text style={yatraStyles.smallButtonText}>Registrations</Text>
              </Pressable>
            </Link>
            <Link href={{ pathname: "/yatras/edit", params: { id: yatra.id } }} asChild>
              <Pressable style={yatraStyles.smallButton}>
                <Text style={yatraStyles.smallButtonText}>Edit</Text>
              </Pressable>
            </Link>
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm, marginTop: spacing.md },
  primaryAction: {
    backgroundColor: colors.saffron[500],
    borderRadius: radii.full,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  primaryActionText: { ...typography.bodyMedium, color: colors.neutral[0] },
  addButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.saffron[500],
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.md,
  },
  addButtonText: { color: colors.neutral[0], fontSize: 20, lineHeight: 22 },
});
