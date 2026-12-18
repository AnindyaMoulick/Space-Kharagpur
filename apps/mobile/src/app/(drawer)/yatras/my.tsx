import { useMemo } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Link } from "expo-router";
import {
  useCancelRegistration,
  useMyRegistrations,
  useProfile,
  useYatraLogistics,
  useYatras,
  type Yatra,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";
import {
  buildPeople,
  dash,
  dateRange,
  Empty,
  formatShortDate,
  isPastYatra,
  MODE_LABEL,
  PAYMENT_LABEL,
  PAYMENT_TONE,
  Pill,
  rupees,
  SectionTitle,
  STATUS_LABEL,
  STATUS_TONE,
  useDevoteeMap,
  yatraStyles,
  type Person,
} from "../../../components/yatra/shared";
import { confirmDestructive } from "../../../utils/confirm";

function notify(title: string, message: string) {
  if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

export default function MyYatrasScreen() {
  const refreshControl = usePullToRefresh();
  const { devotee: me } = useProfile();
  const { data, isLoading } = useMyRegistrations(me?.id);
  const { data: yatras } = useYatras();
  const devoteesById = useDevoteeMap();

  const groups = useMemo(() => {
    const people = buildPeople(data?.registrations ?? [], data?.familyLinks ?? {}, devoteesById);
    const byYatra = new Map<string, Person[]>();
    for (const p of people) {
      const list = byYatra.get(p.registration.yatra_id) ?? [];
      list.push(p);
      byYatra.set(p.registration.yatra_id, list);
    }
    return [...byYatra.entries()]
      .map(([yatraId, list]) => ({ yatra: yatras?.find((y) => y.id === yatraId), people: list }))
      .filter((g): g is { yatra: Yatra; people: Person[] } => Boolean(g.yatra))
      .sort((a, b) => Number(isPastYatra(a.yatra)) - Number(isPastYatra(b.yatra)));
  }, [data, yatras, devoteesById]);

  return (
    <ScrollView style={yatraStyles.screen} contentContainerStyle={yatraStyles.content} refreshControl={refreshControl}>
      {isLoading ? <Empty>Loading…</Empty> : null}
      {!isLoading && !groups.length ? (
        <>
          <Empty>You haven{"\u2019"}t registered for a yatra yet.</Empty>
          <Link href="/yatras/register" asChild>
            <Pressable style={styles.cta}>
              <Text style={styles.ctaText}>Register for a yatra</Text>
            </Pressable>
          </Link>
        </>
      ) : null}
      {groups.map((g) => (
        <YatraBlock key={g.yatra.id} yatra={g.yatra} people={g.people} />
      ))}
    </ScrollView>
  );
}

function YatraBlock({ yatra, people }: { yatra: Yatra; people: Person[] }) {
  const { data: logistics } = useYatraLogistics(yatra.id);
  const cancel = useCancelRegistration();
  const canCancel = yatra.status === "open" && !isPastYatra(yatra);

  const total = people.reduce((sum, p) => sum + Number(p.registration.amount_due), 0);
  const paid = people.reduce((sum, p) => sum + Number(p.registration.amount_paid), 0);

  const roomOf = (p: Person) => {
    const a = logistics?.assignments.find((x) => x.registration_id === p.id);
    return a ? logistics?.rooms.find((r) => r.id === a.room_id) : undefined;
  };
  const seatsOf = (p: Person) =>
    (logistics?.passengers ?? [])
      .filter((x) => x.registration_id === p.id)
      .map((x) => ({ passenger: x, ticket: logistics?.tickets.find((t) => t.id === x.ticket_id) }))
      .filter((x) => x.ticket);

  const handleCancel = async (p: Person) => {
    const ok = await confirmDestructive(`Cancel ${p.name}'s registration?`, `They will be removed from ${yatra.name}.`, "Cancel registration");
    if (!ok) return;
    cancel.mutate(p.id, {
      onError: (e) => notify("Couldn't cancel", e instanceof Error ? e.message : "Please try again."),
    });
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <SectionTitle>{yatra.name}</SectionTitle>
      <View style={yatraStyles.card}>
        <View style={yatraStyles.row}>
          <Text style={[yatraStyles.body, { flex: 1 }]}>
            {[yatra.place, dateRange(yatra.start_date, yatra.end_date)].filter(Boolean).join(" · ")}
          </Text>
          <Pill label={STATUS_LABEL[yatra.status]} tone={STATUS_TONE[yatra.status]} />
        </View>
        <Text style={yatraStyles.muted}>
          {people.length} registered · Paid {rupees(paid)} of {rupees(total)}
          {total - paid > 0 ? ` · ${rupees(total - paid)} pending` : ""}
        </Text>
      </View>

      {people.map((p) => {
        const room = roomOf(p);
        const seats = seatsOf(p);
        const r = p.registration;
        return (
          <View key={p.id} style={yatraStyles.card}>
            <View style={yatraStyles.row}>
              <Text style={[yatraStyles.cardTitle, { flex: 1 }]}>{p.name}</Text>
              <Pill label={PAYMENT_LABEL[r.payment_status]} tone={PAYMENT_TONE[r.payment_status]} />
            </View>
            <Text style={yatraStyles.muted}>
              Paid {rupees(r.amount_paid)} of {rupees(r.amount_due)}
              {r.payment_mode ? ` · ${MODE_LABEL[r.payment_mode]}` : ""}
            </Text>
            <InfoLine label="Room" value={room ? `${room.room_name}${room.place ? ` · ${room.place}` : ""}` : "Not assigned yet"} />
            {seats.length ? (
              seats.map(({ passenger, ticket }) => (
                <InfoLine
                  key={passenger.id}
                  label={ticket?.journey ?? "Train"}
                  value={[
                    [ticket?.train_number, ticket?.train_name].filter(Boolean).join(" "),
                    formatShortDate(ticket?.travel_date),
                    `PNR ${dash(ticket?.pnr)}`,
                    `Coach ${dash(passenger.coach)}, Seat ${dash(passenger.seat)}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                />
              ))
            ) : (
              <InfoLine label="Train" value="No ticket yet" />
            )}
            {canCancel && Number(r.amount_paid) === 0 ? (
              <Pressable onPress={() => handleCancel(p)} hitSlop={8} style={styles.cancel}>
                <Text style={styles.cancelText}>Cancel registration</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function InfoLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoLine}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cta: {
    alignSelf: "center",
    backgroundColor: colors.saffron[500],
    borderRadius: radii.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
  },
  ctaText: { ...typography.bodyMedium, color: colors.neutral[0] },
  infoLine: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs },
  infoLabel: { ...typography.label, color: colors.neutral[600], width: 72 },
  infoValue: { ...typography.body, color: colors.text, flex: 1 },
  cancel: { alignSelf: "flex-start", marginTop: spacing.sm },
  cancelText: { ...typography.label, color: colors.semantic.danger },
});
