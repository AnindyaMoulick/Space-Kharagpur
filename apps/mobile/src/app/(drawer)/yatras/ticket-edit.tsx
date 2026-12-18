import { useMemo, useState } from "react";
import { Alert, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import {
  useCan,
  useDeleteTicket,
  useSaveTicket,
  useYatraLogistics,
  useYatraRegistrations,
  useYatras,
  type TrainTicket,
  type Yatra,
  type YatraLogistics,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { KeyboardAwareScrollView } from "../../../components/keyboard";
import { Button, Input, Label, Segmented } from "../../../components/forms/ui";
import { DateField } from "../../../components/homeContent/formParts";
import { buildPeople, dash, Empty, GENDER_LABEL, SectionTitle, useDevoteeMap, yatraStyles } from "../../../components/yatra/shared";
import { confirmDestructive } from "../../../utils/confirm";

function notify(title: string, message: string) {
  if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

type JourneyKind = "Onward" | "Return" | "custom";
const JOURNEYS: { value: JourneyKind; label: string }[] = [
  { value: "Onward", label: "Onward" },
  { value: "Return", label: "Return" },
  { value: "custom", label: "Other" },
];

type Seat = { coach: string; seat: string };

export default function TicketEditScreen() {
  const { yatraId, id } = useLocalSearchParams<{ yatraId: string; id?: string }>();
  const canManage = useCan().can("manage_yatras");
  const { data: yatras } = useYatras();
  const { data: logistics, isLoading } = useYatraLogistics(yatraId);
  const yatra = yatras?.find((y) => y.id === yatraId);
  const existing = id ? logistics?.tickets.find((t) => t.id === id) : undefined;

  if (!canManage) return <Empty>Only yatra organisers can edit tickets.</Empty>;
  if (!logistics) return <Empty>{isLoading ? "Loading…" : "Couldn\u2019t load this yatra."}</Empty>;
  if (id && !existing) return <Empty>This ticket no longer exists.</Empty>;
  return (
    <TicketForm
      key={existing?.id ?? "new"}
      yatraId={yatraId}
      yatra={yatra}
      existing={existing}
      logistics={logistics}
    />
  );
}

function TicketForm({
  yatraId,
  yatra,
  existing,
  logistics,
}: {
  yatraId: string;
  yatra: Yatra | undefined;
  existing: TrainTicket | undefined;
  logistics: YatraLogistics;
}) {
  const id = existing?.id;
  const { data: regs } = useYatraRegistrations(yatraId);
  const devoteesById = useDevoteeMap();
  const save = useSaveTicket();
  const remove = useDeleteTicket();

  const standard = existing?.journey === "Onward" || existing?.journey === "Return";
  const [kind, setKind] = useState<JourneyKind>(
    !existing ? "Onward" : standard ? (existing.journey as JourneyKind) : "custom",
  );
  const [customJourney, setCustomJourney] = useState(existing && !standard ? existing.journey : "");
  const [trainName, setTrainName] = useState(existing?.train_name ?? "");
  const [trainNumber, setTrainNumber] = useState(existing?.train_number ?? "");
  const [travelDate, setTravelDate] = useState<string | null>(
    existing ? existing.travel_date : (yatra?.start_date ?? null),
  );
  const [pnr, setPnr] = useState(existing?.pnr ?? "");
  const [bookedBy, setBookedBy] = useState(existing?.booked_by ?? "");
  const [seats, setSeats] = useState<Map<string, Seat>>(
    () =>
      new Map(
        logistics.passengers
          .filter((p) => p.ticket_id === id)
          .map((p) => [p.registration_id, { coach: p.coach ?? "", seat: p.seat ?? "" }]),
      ),
  );

  const people = useMemo(
    () => buildPeople(regs?.registrations ?? [], regs?.familyLinks ?? {}, devoteesById),
    [regs, devoteesById],
  );

  // Who already travels on another ticket of the same journey.
  const journey = kind === "custom" ? customJourney.trim() : kind;
  const elsewhere = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of logistics.passengers) {
      const t = logistics.tickets.find((x) => x.id === p.ticket_id);
      if (t && t.id !== id && t.journey === journey) map.set(p.registration_id, t.pnr ?? "another ticket");
    }
    return map;
  }, [logistics, id, journey]);

  const toggle = (regId: string) =>
    setSeats((prev) => {
      const next = new Map(prev);
      if (next.has(regId)) next.delete(regId);
      else next.set(regId, { coach: "", seat: "" });
      return next;
    });

  const setSeat = (regId: string, field: keyof Seat, value: string) =>
    setSeats((prev) => {
      const next = new Map(prev);
      next.set(regId, { ...(next.get(regId) ?? { coach: "", seat: "" }), [field]: value });
      return next;
    });

  const handleSave = () => {
    if (!yatraId || !journey) return;
    save.mutate(
      {
        id: existing?.id,
        yatra_id: yatraId,
        journey,
        train_name: trainName.trim() || null,
        train_number: trainNumber.trim() || null,
        travel_date: travelDate,
        pnr: pnr.trim() || null,
        booked_by: bookedBy.trim() || null,
        passengers: [...seats.entries()].map(([registration_id, s]) => ({
          registration_id,
          coach: s.coach.trim().toUpperCase() || null,
          seat: s.seat.trim() || null,
        })),
      },
      {
        onSuccess: () => router.back(),
        onError: (e) => notify("Couldn't save ticket", e instanceof Error ? e.message : "Please try again."),
      },
    );
  };

  const handleDelete = async () => {
    if (!existing) return;
    const ok = await confirmDestructive("Delete this ticket?", "Its passengers and seats are removed too.");
    if (!ok) return;
    remove.mutate(existing.id, {
      onSuccess: () => router.back(),
      onError: (e) => notify("Couldn't delete", e instanceof Error ? e.message : "Please try again."),
    });
  };

  return (
    <>
      <Stack.Screen options={{ title: existing ? "Edit Ticket" : "New Ticket" }} />
      <KeyboardAwareScrollView style={yatraStyles.screen} contentContainerStyle={yatraStyles.content}>
        {yatra ? <Text style={yatraStyles.muted}>{yatra.name}</Text> : null}

        <Label>Journey</Label>
        <Segmented value={kind} options={JOURNEYS} onChange={setKind} />
        {kind === "custom" ? (
          <Input value={customJourney} onChangeText={setCustomJourney} placeholder="e.g. Puri to Vrindavan" />
        ) : null}

        <Label>Train number</Label>
        <Input value={trainNumber} onChangeText={setTrainNumber} placeholder="e.g. 12841" keyboardType="number-pad" />
        <Label>Train name</Label>
        <Input value={trainName} onChangeText={setTrainName} placeholder="e.g. Coromandel Express" />
        <Label>Travel date</Label>
        <DateField value={travelDate} onChange={setTravelDate} clearable />
        <Label>PNR</Label>
        <Input value={pnr} onChangeText={setPnr} placeholder="10-digit PNR" keyboardType="number-pad" />
        <Label>Booked by</Label>
        <Input value={bookedBy} onChangeText={setBookedBy} placeholder="Name" />

        <SectionTitle>Passengers ({seats.size})</SectionTitle>
        <Text style={yatraStyles.muted}>Tick who travels on this PNR, then fill in coach and seat/berth.</Text>
        {!people.length ? <Empty>No one is registered for this yatra yet.</Empty> : null}
        {people.map((p) => {
          const on = seats.has(p.id);
          const seat = seats.get(p.id);
          const other = elsewhere.get(p.id);
          return (
            <View key={p.id} style={[styles.passenger, on && styles.passengerOn]}>
              <Pressable onPress={() => toggle(p.id)} style={styles.passengerHead} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                <View style={[styles.checkbox, on && styles.checkboxOn]}>{on ? <Text style={styles.check}>✓</Text> : null}</View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{p.name}</Text>
                  <Text style={yatraStyles.muted}>
                    {p.gender ? GENDER_LABEL[p.gender] : dash(null)} · Family: {p.familyName}
                  </Text>
                  {other ? <Text style={yatraStyles.warning}>Already on {journey} PNR {other}</Text> : null}
                </View>
              </Pressable>
              {on ? (
                <View style={styles.seatRow}>
                  <TextInput
                    style={styles.seatInput}
                    value={seat?.coach ?? ""}
                    onChangeText={(v) => setSeat(p.id, "coach", v)}
                    placeholder="Coach (S4)"
                    placeholderTextColor={colors.neutral[400]}
                    autoCapitalize="characters"
                  />
                  <TextInput
                    style={styles.seatInput}
                    value={seat?.seat ?? ""}
                    onChangeText={(v) => setSeat(p.id, "seat", v)}
                    placeholder="Seat / berth (32 LB)"
                    placeholderTextColor={colors.neutral[400]}
                    autoCapitalize="characters"
                  />
                </View>
              ) : null}
            </View>
          );
        })}

        <Button title={save.isPending ? "Saving…" : "Save ticket"} onPress={handleSave} disabled={!journey || save.isPending} />
        {existing ? <Button title="Delete ticket" variant="danger" onPress={handleDelete} disabled={remove.isPending} /> : null}
      </KeyboardAwareScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  passenger: {
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.md,
    gap: spacing.sm,
  },
  passengerOn: { borderColor: colors.saffron[500], backgroundColor: colors.saffron[50] },
  passengerHead: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44 },
  checkbox: {
    width: 28,
    height: 28,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.neutral[300],
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.card,
  },
  checkboxOn: { backgroundColor: colors.saffron[500], borderColor: colors.saffron[500] },
  check: { color: colors.neutral[0], fontSize: 16, fontWeight: "700" },
  name: { ...typography.bodyMedium, color: colors.text },
  seatRow: { flexDirection: "row", gap: spacing.sm },
  seatInput: {
    ...typography.body,
    flex: 1,
    color: colors.text,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
});
