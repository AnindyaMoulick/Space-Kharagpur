import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import {
  useCan,
  useCheckIn,
  useEventSummary,
  useEvents,
  type CheckInResult,
  type CheckInType,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { Button, Card, Centered, Hint, Input, Label, Segmented, formStyles } from "../../components/forms/ui";
import { KeyboardAwareScrollView } from "../../components/keyboard";
import { CameraScanner } from "../../components/checkin/CameraScanner";
import { expoCamera } from "../../components/checkin/camera";

// Attendance and prasad check-in. Devotees with manage_attendance (event
// entry) and/or manage_prasadam (prasad counter) scan the QR on a person's pass (SSF:REG:<code>, shown after they submit a
// registration form) or type the code printed under it. check_in() in the
// database does the work and refuses a second check-in of the same type.

const MODE_OPTIONS: readonly { value: CheckInType; label: string }[] = [
  { value: "event", label: "Event entry" },
  { value: "prasad", label: "Prasad" },
];

const PRASAD_LABEL: Record<string, string> = { normal: "Normal prasad", phalahar: "Phalahar" };

type Logged = { id: number; mode: CheckInType; result: CheckInResult | { result: "error"; message: string } };

export default function CheckInScreen() {
  const params = useLocalSearchParams<{ eventId?: string }>();
  const access = useCan();
  const modes = MODE_OPTIONS.filter((option) =>
    access.can(option.value === "event" ? "manage_attendance" : "manage_prasadam"),
  );
  const canSeeCounts = access.canAny(["manage_events", "view_event_reports"]);

  // Without an event chosen, check_in() accepts a pass for any event.
  const events = useEvents(false);
  const [eventId, setEventId] = useState<string | null>(params.eventId ?? null);
  // The drawer keeps this screen mounted, so opening it again from another
  // event's page only changes the param: follow it.
  const [seenParam, setSeenParam] = useState(params.eventId);
  if (params.eventId !== seenParam) {
    setSeenParam(params.eventId);
    if (params.eventId) setEventId(params.eventId);
  }
  const summary = useEventSummary(canSeeCounts && eventId ? eventId : undefined);

  const [chosenMode, setMode] = useState<CheckInType>("event");
  // Someone with only prasad access lands straight in prasad mode.
  const mode: CheckInType = modes.some((m) => m.value === chosenMode) ? chosenMode : (modes[0]?.value ?? "event");
  const [code, setCode] = useState("");
  const [log, setLog] = useState<Logged[]>([]);
  const checkIn = useCheckIn();

  if (access.isLoading) return <Centered>Loading…</Centered>;
  if (modes.length === 0) return <Centered>You don’t have permission to check people in.</Centered>;

  const current = log[0];
  const busy = checkIn.isPending;

  const submit = (scanned: string) => {
    const value = scanned.trim();
    if (!value || busy) return;
    const scanMode = mode;
    checkIn.mutate(
      { scanned: value, type: scanMode, eventId },
      {
        onSuccess: (result) => {
          setLog((prev) => [{ id: Date.now(), mode: scanMode, result }, ...prev].slice(0, 20));
          if (result.result === "checked_in" || result.result === "already") setCode("");
        },
        onError: (error) => {
          setLog((prev) =>
            [{ id: Date.now(), mode: scanMode, result: { result: "error" as const, message: error.message } }, ...prev].slice(
              0,
              20,
            ),
          );
        },
      },
    );
  };

  const pickable = (events.data ?? []).filter((e) => e.status === "published" || e.id === eventId);

  return (
    // Keyboard-aware so the pass-code box (and the button under it) stays
    // above the keyboard while typing.
    <KeyboardAwareScrollView
      style={formStyles.screen}
      contentContainerStyle={formStyles.content}
      keyboardShouldPersistTaps="handled"
      bottomOffset={96}
    >
      {modes.length > 1 ? (
        <Segmented value={mode} options={modes} onChange={setMode} />
      ) : (
        <Text style={styles.modeTitle}>{modes[0]?.label}</Text>
      )}

      {(events.data ?? []).length > 0 ? (
        <>
          <Label>Event</Label>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Chip label="Any event" active={eventId === null} onPress={() => setEventId(null)} />
            {pickable.map((e) => (
              <Chip key={e.id} label={e.name} active={eventId === e.id} onPress={() => setEventId(e.id)} />
            ))}
          </ScrollView>
          {eventId ? <Hint>Passes for other events will be refused.</Hint> : null}
        </>
      ) : null}

      {summary.data ? (
        <View style={styles.counts}>
          <Count label="Checked in" value={summary.data.checked_in} of={summary.data.registrations} />
          <Count label="Prasad served" value={summary.data.prasad_served} of={summary.data.registrations} />
        </View>
      ) : null}

      <View style={{ marginTop: spacing.md }}>
        {expoCamera ? (
          <CameraScanner paused={busy} onScan={submit} />
        ) : (
          <Card>
            <Text style={styles.body}>
              This copy of the app can’t use the camera yet. Install the latest version to scan QR codes. Until then,
              type the code printed under the QR.
            </Text>
          </Card>
        )}
      </View>

      {current ? <ResultCard entry={current} /> : null}

      <Label>Or type the pass code</Label>
      <View style={styles.inputRow}>
        <Input
          value={code}
          onChangeText={setCode}
          placeholder="e.g. A1B2C3"
          autoCapitalize="characters"
          autoCorrect={false}
          returnKeyType="go"
          onSubmitEditing={() => submit(code)}
          style={{ flex: 1 }}
        />
      </View>
      <Button title={busy ? "Checking…" : mode === "event" ? "Check in" : "Serve prasad"} onPress={() => submit(code)} disabled={busy || !code.trim()} />

      {log.length > 1 ? (
        <>
          <Label>Earlier on this device</Label>
          {log.slice(1).map((entry) => (
            <Text key={entry.id} style={styles.logLine}>
              {entry.mode === "event" ? "Entry" : "Prasad"} · {summaryLine(entry.result)}
            </Text>
          ))}
        </>
      ) : null}
    </KeyboardAwareScrollView>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function Count({ label, value, of }: { label: string; value: number; of: number }) {
  return (
    <View style={styles.count}>
      <Text style={styles.countValue}>
        {value}
        <Text style={styles.countOf}> / {of}</Text>
      </Text>
      <Text style={styles.countLabel}>{label}</Text>
    </View>
  );
}

const TONES = {
  good: { bg: "#DFF5E3", fg: "#1E6B34", border: "#7BC68E" },
  warn: { bg: "#FFF1D6", fg: "#8A5A00", border: "#E8C065" },
  bad: { bg: "#FBE0DC", fg: "#9B2C1E", border: "#E39A8F" },
};

type Described = {
  tone: keyof typeof TONES;
  title: string;
  detail?: string;
  /** For a real pass: exactly the three things the person at the gate needs. */
  person?: { name: string; position: string; prasad: string; people: string | null };
};

function personOf(r: CheckInResult): Described["person"] {
  return {
    name: r.name?.trim() || "—",
    position: r.position?.trim() || "Not given",
    prasad: r.prasad ? (PRASAD_LABEL[r.prasad] ?? r.prasad) : "Not chosen",
    people: peopleOf(r),
  };
}

/** Non-students: how many people this pass admits ("4 (1 + 3 family)"). */
function peopleOf(r: CheckInResult): string | null {
  if (r.position?.trim().toLowerCase() === "student") return null;
  const family = r.family_count ?? 0;
  if (!r.position?.trim() && family === 0) return null;
  const total = 1 + family;
  return family > 0 ? `${total} (1 + ${family} family)` : "1 (coming alone)";
}

function describe(entry: Logged): Described {
  const r = entry.result;
  const what = entry.mode === "event" ? "Checked in" : "Prasad given";
  switch (r.result) {
    case "checked_in":
      return { tone: "good", title: `✓ ${what}`, person: personOf(r) };
    case "already":
      return {
        tone: "warn",
        title: entry.mode === "event" ? "Already checked in" : "Prasad already given",
        person: personOf(r),
      };
    case "wrong_event":
      return { tone: "bad", title: "Pass is for a different event", person: personOf(r) };
    case "form_link":
      return { tone: "bad", title: "That’s the form’s QR, not a pass", detail: "Ask for the pass shown after they registered." };
    case "invalid":
      return { tone: "bad", title: "Pass not found", detail: "Check the code and try again." };
    case "not_allowed":
      return { tone: "bad", title: "You’re not allowed to check people in" };
    case "error":
      return { tone: "bad", title: "Couldn’t check in", detail: r.message };
  }
}

function summaryLine(result: Logged["result"]): string {
  switch (result.result) {
    case "checked_in":
      return `✓ ${result.name ?? ""}`;
    case "already":
      return `already · ${result.name ?? ""}`;
    case "wrong_event":
      return `other event · ${result.name ?? ""}`;
    case "form_link":
      return "form QR";
    case "invalid":
      return "not found";
    case "not_allowed":
      return "not allowed";
    case "error":
      return "error";
  }
}

function ResultCard({ entry }: { entry: Logged }) {
  const { tone, title, detail, person } = describe(entry);
  const palette = TONES[tone];
  return (
    <View
      style={[styles.result, { backgroundColor: palette.bg, borderColor: palette.border }]}
      accessibilityLiveRegion="polite"
    >
      <Text style={[styles.resultStatus, { color: palette.fg }]}>{title}</Text>
      {person ? (
        <>
          <Text style={[styles.resultTitle, { color: palette.fg }]}>{person.name}</Text>
          <Text style={[styles.resultDetail, { color: palette.fg }]}>
            Category: <Text style={styles.resultValue}>{person.position}</Text>
          </Text>
          {person.people ? (
            <Text style={[styles.resultPeople, { color: palette.fg }]}>
              People: <Text style={styles.resultValue}>{person.people}</Text>
            </Text>
          ) : null}
          <Text style={[styles.resultDetail, { color: palette.fg }]}>
            Prasad: <Text style={styles.resultValue}>{person.prasad}</Text>
          </Text>
        </>
      ) : detail ? (
        <Text style={[styles.resultDetail, { color: palette.fg }]}>{detail}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { ...typography.body, color: colors.neutral[700] },
  modeTitle: { ...typography.h3, color: colors.text },
  chips: { gap: spacing.sm, paddingVertical: 2 },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.full,
    backgroundColor: colors.neutral[100],
    maxWidth: 220,
  },
  chipActive: { backgroundColor: colors.saffron[500] },
  chipText: { ...typography.label, color: colors.neutral[600] },
  chipTextActive: { color: colors.neutral[0] },
  counts: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md },
  count: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.md,
  },
  countValue: { ...typography.h2, color: colors.text },
  countOf: { ...typography.body, color: colors.neutral[500] },
  countLabel: { ...typography.caption, color: colors.neutral[600] },
  result: { borderRadius: radii.lg, borderWidth: 1, padding: spacing.lg, marginTop: spacing.md, gap: 4 },
  resultTitle: { ...typography.h3 },
  resultDetail: { ...typography.body },
  resultStatus: { ...typography.bodyMedium },
  resultValue: { fontWeight: "700" },
  resultPeople: { ...typography.bodyMedium, fontSize: 18, lineHeight: 26 },
  inputRow: { flexDirection: "row", gap: spacing.sm },
  logLine: { ...typography.caption, color: colors.neutral[600], paddingVertical: 2 },
});
