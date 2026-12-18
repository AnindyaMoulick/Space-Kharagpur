import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useCan, useYatraLogistics, useYatraRegistrations } from "@space-kharagpur/api";
import { colors, spacing, typography } from "@space-kharagpur/ui";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";
import { Button } from "../../../components/forms/ui";
import {
  buildPeople,
  Chip,
  dash,
  Empty,
  formatShortDate,
  GENDER_LABEL,
  PersonRow,
  SectionTitle,
  SummaryChips,
  useDevoteeMap,
  useSelectedYatra,
  YatraPicker,
  yatraStyles,
} from "../../../components/yatra/shared";

export default function TicketsScreen() {
  const refreshControl = usePullToRefresh();
  const canManage = useCan().can("manage_yatras");
  const { yatras, yatraId, setYatraId } = useSelectedYatra();
  const { data: regs } = useYatraRegistrations(yatraId);
  const { data: logistics, isLoading } = useYatraLogistics(yatraId);
  const devoteesById = useDevoteeMap();

  const people = useMemo(
    () => buildPeople(regs?.registrations ?? [], regs?.familyLinks ?? {}, devoteesById),
    [regs, devoteesById],
  );
  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const tickets = useMemo(() => logistics?.tickets ?? [], [logistics]);
  const passengers = logistics?.passengers ?? [];

  const journeys = useMemo(() => {
    const set = new Set(tickets.map((t) => t.journey));
    if (!set.size) return ["Onward", "Return"];
    return [...set];
  }, [tickets]);
  const [journey, setJourney] = useState<string | null>(null);
  const activeJourney = journey && journeys.includes(journey) ? journey : journeys[0];

  if (!canManage) return <Empty>Only yatra organisers can manage train tickets.</Empty>;

  const ticketedIds = new Set(
    passengers
      .filter((p) => tickets.find((t) => t.id === p.ticket_id)?.journey === activeJourney)
      .map((p) => p.registration_id),
  );
  const withoutTicket = people.filter((p) => !ticketedIds.has(p.id));

  return (
    <ScrollView style={yatraStyles.screen} contentContainerStyle={yatraStyles.content} refreshControl={refreshControl}>
      <YatraPicker yatras={yatras} value={yatraId} onChange={setYatraId} />
      <SummaryChips
        items={[
          { label: "Tickets", value: tickets.length },
          { label: "Seats", value: passengers.length },
          { label: "Registered", value: people.length },
        ]}
      />
      <Button
        title="+ Add ticket"
        disabled={!yatraId}
        onPress={() => yatraId && router.push({ pathname: "/yatras/ticket-edit", params: { yatraId } })}
      />

      {isLoading ? <Empty>Loading…</Empty> : null}
      {!isLoading && yatraId && !tickets.length ? <Empty>No tickets entered yet.</Empty> : null}

      {tickets.map((t) => {
        const list = passengers.filter((p) => p.ticket_id === t.id);
        return (
          <Pressable
            key={t.id}
            style={({ pressed }) => [yatraStyles.card, pressed && { opacity: 0.7 }]}
            onPress={() => router.push({ pathname: "/yatras/ticket-edit", params: { yatraId: t.yatra_id, id: t.id } })}
          >
            <View style={yatraStyles.row}>
              <Text style={[yatraStyles.cardTitle, { flex: 1 }]}>PNR {dash(t.pnr)}</Text>
              <Text style={styles.journey}>{t.journey}</Text>
            </View>
            <Text style={yatraStyles.body}>
              🚆 {[t.train_number, t.train_name].filter(Boolean).join(" ") || dash(null)} · {formatShortDate(t.travel_date)}
            </Text>
            <Text style={yatraStyles.muted}>
              Booked by {dash(t.booked_by)} · {list.length} passenger{list.length === 1 ? "" : "s"}
            </Text>
            {list.map((p) => (
              <View key={p.id} style={styles.passenger}>
                <Text style={[yatraStyles.body, { flex: 1 }]}>{peopleById.get(p.registration_id)?.name ?? dash(null)}</Text>
                <Text style={[styles.seat, !p.coach && !p.seat && styles.seatMissing]}>
                  {p.coach || p.seat ? `${dash(p.coach)} / ${dash(p.seat)}` : "No seat"}
                </Text>
              </View>
            ))}
            <Text style={styles.editHint}>Tap to edit or allocate seats</Text>
          </Pressable>
        );
      })}

      {yatraId && people.length ? (
        <>
          <SectionTitle>Without a ticket</SectionTitle>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
            {journeys.map((j) => (
              <Chip key={j} label={j} selected={j === activeJourney} onPress={() => setJourney(j)} />
            ))}
          </ScrollView>
          {withoutTicket.length ? (
            withoutTicket.map((p) => (
              <PersonRow
                key={p.id}
                person={p}
                detail={`${p.gender ? GENDER_LABEL[p.gender] : dash(null)} · Family: ${p.familyName}`}
              />
            ))
          ) : (
            <Empty>Everyone has a {activeJourney} ticket.</Empty>
          )}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  journey: { ...typography.label, color: colors.primary },
  passenger: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.neutral[100],
  },
  seat: { ...typography.label, color: colors.text, fontVariant: ["tabular-nums"] },
  seatMissing: { color: colors.semantic.danger },
  editHint: { ...typography.caption, color: colors.saffron[600], marginTop: spacing.xs },
});
