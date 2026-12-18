import { useMemo, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Link, router, useLocalSearchParams } from "expo-router";
import {
  formatAadhaarNumber,
  isValidAadhaarNumber,
  normalizeAadhaarNumber,
  safeDevoteeName,
  useCan,
  useDevoteeIdProof,
  useFamilyLinks,
  useProfile,
  useRegisterForYatra,
  useSaveDevoteeIdProof,
  useYatraRegistrations,
  useYatras,
  type NewRegistration,
  type Yatra,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { Button, Hint, Input, Label } from "../../../components/forms/ui";
import { DevoteePickerModal } from "../../../components/yatra/DevoteePickerModal";
import {
  ageFrom,
  dash,
  dateRange,
  Empty,
  GENDER_LABEL,
  isPastYatra,
  Pill,
  rupees,
  SectionTitle,
  STATUS_LABEL,
  STATUS_TONE,
  useDevoteeMap,
  yatraStyles,
} from "../../../components/yatra/shared";

function notify(title: string, message: string) {
  if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

/** Someone who can be ticked in step 2. `key` is "d:<devoteeId>" or "f:<familyLinkId>". */
type Candidate = {
  key: string;
  name: string;
  detail: string;
  avatarUrl: string | null;
  person: NewRegistration;
};

const STEPS = ["Yatra", "Devotees", "Confirm"];

export default function RegisterScreen() {
  const params = useLocalSearchParams<{ yatraId?: string }>();
  const { devotee: me, isAdmin } = useProfile();
  const isYatraAdmin = useCan().can("manage_yatras");
  const { data: yatras, isLoading } = useYatras();
  const devoteesById = useDevoteeMap();

  const [step, setStep] = useState(params.yatraId ? 1 : 0);
  const [yatraId, setYatraId] = useState<string | undefined>(params.yatraId);
  const [pickedHeadId, setHeadId] = useState<string | undefined>(undefined);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [extraIds, setExtraIds] = useState<string[]>([]);
  const [picker, setPicker] = useState<"head" | "extra" | null>(null);
  const [doneCount, setDoneCount] = useState<number | null>(null);
  const [aadhaar, setAadhaar] = useState("");

  const headId = pickedHeadId ?? me?.id;
  const canEditHeadAadhaar = Boolean(headId && (headId === me?.id || isAdmin));

  const register = useRegisterForYatra();
  const saveIdProof = useSaveDevoteeIdProof();
  const headIdProof = useDevoteeIdProof(headId, canEditHeadAadhaar);
  const { data: family } = useFamilyLinks(headId);
  const { data: existing } = useYatraRegistrations(yatraId);

  const savedAadhaar = headIdProof.data?.aadhaar_number ?? null;
  const syncKey = `${headId ?? ""}:${headIdProof.isSuccess ? (savedAadhaar ?? "") : "loading"}`;
  const [syncedAadhaarKey, setSyncedAadhaarKey] = useState<string | null>(null);
  if (headIdProof.isSuccess && syncKey !== syncedAadhaarKey) {
    setSyncedAadhaarKey(syncKey);
    setAadhaar(formatAadhaarNumber(savedAadhaar));
  }

  // Devotees: open, upcoming yatras. Organisers can also add to closed ones.
  const choosable = (yatras ?? []).filter(
    (y) => !isPastYatra(y) && (y.status === "open" || (isYatraAdmin && y.status === "closed")),
  );
  const yatra = yatras?.find((y) => y.id === yatraId);
  const head = headId ? devoteesById.get(headId) : undefined;

  const registeredKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const r of existing?.registrations ?? []) {
      if (r.devotee_id) keys.add(`d:${r.devotee_id}`);
      if (r.family_link_id) keys.add(`f:${r.family_link_id}`);
    }
    return keys;
  }, [existing]);

  const candidates = useMemo((): Candidate[] => {
    const list: Candidate[] = [];
    const describeDevotee = (id: string, relation: string | null, extra?: boolean): Candidate | null => {
      const d = devoteesById.get(id);
      if (!d) return null;
      const age = ageFrom(d.date_of_birth);
      return {
        key: `d:${id}`,
        name: safeDevoteeName(d) + (id === me?.id ? " (me)" : ""),
        detail: [relation ?? (extra ? "Added by organiser" : null), d.gender ? GENDER_LABEL[d.gender] : null, age != null ? `${age} yrs` : null]
          .filter(Boolean)
          .join(" · "),
        avatarUrl: d.avatar_url,
        person: { devotee_id: id, family_link_id: null },
      };
    };
    if (headId) {
      const self = describeDevotee(headId, headId === me?.id ? "Myself" : "Family head");
      if (self) list.push(self);
    }
    for (const link of family ?? []) {
      if (link.member_devotee_id) {
        const c = describeDevotee(link.member_devotee_id, dash(link.relation));
        if (c) list.push(c);
      } else {
        const age = ageFrom(link.date_of_birth);
        list.push({
          key: `f:${link.id}`,
          name: dash(link.name),
          detail: [dash(link.relation), link.gender ? GENDER_LABEL[link.gender] : null, age != null ? `${age} yrs` : null]
            .filter(Boolean)
            .join(" · "),
          avatarUrl: null,
          person: { devotee_id: null, family_link_id: link.id },
        });
      }
    }
    for (const id of extraIds) {
      if (list.some((c) => c.key === `d:${id}`)) continue;
      const c = describeDevotee(id, null, true);
      if (c) list.push(c);
    }
    return list;
  }, [headId, family, extraIds, devoteesById, me?.id]);

  const chosen = candidates.filter((c) => selected.has(c.key) && !registeredKeys.has(c.key));
  const fee = Number(yatra?.fee_per_person ?? 0);

  const toggle = (key: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const confirm = async () => {
    if (!yatra || !headId || !chosen.length) return;
    const normalizedAadhaar = normalizeAadhaarNumber(aadhaar);
    if (canEditHeadAadhaar && normalizedAadhaar && !isValidAadhaarNumber(normalizedAadhaar)) {
      notify("Invalid Aadhaar number", "Enter a valid 12-digit Aadhaar card number, or leave it blank.");
      return;
    }

    try {
      if (canEditHeadAadhaar && headIdProof.isSuccess && (normalizedAadhaar || null) !== savedAadhaar) {
        await saveIdProof.mutateAsync({ devoteeId: headId, aadhaarNumber: normalizedAadhaar || null });
      }
      await register.mutateAsync({
        yatraId: yatra.id,
        familyHeadId: headId,
        amountDue: fee,
        people: chosen.map((c) => c.person),
      });
      setDoneCount(chosen.length);
    } catch (e) {
      notify("Couldn't register", e instanceof Error ? e.message : "Please try again.");
    }
  };

  if (doneCount !== null && yatra) {
    return (
      <ScrollView style={yatraStyles.screen} contentContainerStyle={yatraStyles.content}>
        <View style={[yatraStyles.card, { alignItems: "center", gap: spacing.sm }]}>
          <Text style={{ fontSize: 40 }}>🙏</Text>
          <Text style={yatraStyles.cardTitle}>Registered!</Text>
          <Text style={[yatraStyles.body, { textAlign: "center" }]}>
            {doneCount} {doneCount === 1 ? "person is" : "people are"} registered for {yatra.name}.
          </Text>
          <Text style={yatraStyles.muted}>Total fee {rupees(fee * doneCount)} — pay the organisers.</Text>
        </View>
        <Button title="Go to My Yatras" onPress={() => router.replace("/yatras/my")} />
        <Button
          title="Register more people"
          variant="outline"
          onPress={() => {
            setDoneCount(null);
            setSelected(new Set());
            setStep(1);
          }}
        />
      </ScrollView>
    );
  }

  return (
    <>
      <View style={styles.stepper}>
        {STEPS.map((label, i) => (
          <View key={label} style={styles.stepItem}>
            <View style={[styles.stepDot, i <= step && styles.stepDotActive]}>
              <Text style={[styles.stepNumber, i <= step && styles.stepNumberActive]}>{i + 1}</Text>
            </View>
            <Text style={[styles.stepLabel, i === step && styles.stepLabelActive]}>{label}</Text>
          </View>
        ))}
      </View>

      <ScrollView style={yatraStyles.screen} contentContainerStyle={yatraStyles.content}>
        {step === 0 ? (
          <>
            <SectionTitle>Choose a yatra</SectionTitle>
            {isLoading ? <Empty>Loading…</Empty> : null}
            {!isLoading && !choosable.length ? <Empty>No yatra is open for registration right now.</Empty> : null}
            {choosable.map((y) => (
              <YatraOption
                key={y.id}
                yatra={y}
                selected={y.id === yatraId}
                onPress={() => {
                  setYatraId(y.id);
                  setSelected(new Set());
                  setStep(1);
                }}
              />
            ))}
          </>
        ) : null}

        {step === 1 && yatra ? (
          <>
            <YatraOption yatra={yatra} selected onPress={() => setStep(0)} compact />

            {isYatraAdmin ? (
              <View style={yatraStyles.card}>
                <Text style={yatraStyles.muted}>Registering the family of</Text>
                <View style={yatraStyles.row}>
                  <Text style={[yatraStyles.cardTitle, { flex: 1 }]}>{head ? safeDevoteeName(head) : dash(null)}</Text>
                  <Pressable style={yatraStyles.smallButton} onPress={() => setPicker("head")}>
                    <Text style={yatraStyles.smallButtonText}>Change</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            <SectionTitle
              right={
                <Link href={{ pathname: "/yatras/family", params: headId && headId !== me?.id ? { userId: headId } : {} }} asChild>
                  <Pressable hitSlop={8}>
                    <Text style={styles.link}>Edit family</Text>
                  </Pressable>
                </Link>
              }
            >
              Who is going?
            </SectionTitle>

            {candidates.map((c) => {
              const already = registeredKeys.has(c.key);
              const isOn = already || selected.has(c.key);
              return (
                <Pressable
                  key={c.key}
                  disabled={already}
                  onPress={() => toggle(c.key)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isOn, disabled: already }}
                  style={[styles.option, isOn && styles.optionOn, already && styles.optionDone]}
                >
                  <View style={[styles.checkbox, isOn && styles.checkboxOn]}>
                    {isOn ? <Text style={styles.check}>✓</Text> : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.optionName}>{c.name}</Text>
                    <Text style={yatraStyles.muted}>{already ? "Already registered" : c.detail || dash(null)}</Text>
                  </View>
                </Pressable>
              );
            })}

            {isYatraAdmin ? (
              <Button title="+ Add any devotee" variant="outline" onPress={() => setPicker("extra")} />
            ) : null}

            <Button
              title={chosen.length ? `Next — ${chosen.length} selected` : "Select at least one person"}
              onPress={() => setStep(2)}
              disabled={!chosen.length}
            />
          </>
        ) : null}

        {step === 2 && yatra ? (
          <>
            <View style={yatraStyles.card}>
              <Text style={yatraStyles.cardTitle}>{yatra.name}</Text>
              {yatra.place ? <Text style={yatraStyles.body}>📍 {yatra.place}</Text> : null}
              <Text style={yatraStyles.body}>🗓️ {dateRange(yatra.start_date, yatra.end_date)}</Text>
            </View>

            <View style={yatraStyles.card}>
              {chosen.map((c) => (
                <View key={c.key} style={styles.summaryRow}>
                  <Text style={[yatraStyles.body, { flex: 1 }]}>{c.name}</Text>
                  <Text style={yatraStyles.body}>{rupees(fee)}</Text>
                </View>
              ))}
              <View style={[styles.summaryRow, styles.totalRow]}>
                <Text style={[styles.total, { flex: 1 }]}>
                  Total ({chosen.length} × {rupees(fee)})
                </Text>
                <Text style={styles.total}>{rupees(fee * chosen.length)}</Text>
              </View>
            </View>
            {canEditHeadAadhaar ? (
              <View style={yatraStyles.card}>
                <Label>Aadhaar Card Number</Label>
                <Input
                  value={aadhaar}
                  onChangeText={(text) => setAadhaar(formatAadhaarNumber(text.replace(/\D/g, "").slice(0, 12)))}
                  placeholder="12-digit Aadhaar number (e.g. 1234 5678 9012)"
                  keyboardType="number-pad"
                  maxLength={14}
                />
                <Hint>
                  Give your Aadhaar card number (saved privately for Yatra organisers — no ID photo needed).
                </Hint>
              </View>
            ) : null}

            <Text style={yatraStyles.muted}>Payment is collected by the organisers; they update it in the app.</Text>

            <Button
              title={register.isPending || saveIdProof.isPending ? "Registering…" : "Confirm registration"}
              onPress={confirm}
              disabled={register.isPending || saveIdProof.isPending}
            />
            <Button title="Back" variant="outline" onPress={() => setStep(1)} />
          </>
        ) : null}
      </ScrollView>

      <DevoteePickerModal
        visible={picker !== null}
        title={picker === "head" ? "Whose family?" : "Add a devotee"}
        onClose={() => setPicker(null)}
        onPick={(d) => {
          if (picker === "head") {
            setHeadId(d.id);
            setAadhaar("");
            setSyncedAadhaarKey(null);
            setSelected(new Set());
            setExtraIds([]);
          } else {
            setExtraIds((ids) => (ids.includes(d.id) ? ids : [...ids, d.id]));
            setSelected((prev) => new Set(prev).add(`d:${d.id}`));
          }
          setPicker(null);
        }}
      />
    </>
  );
}

function YatraOption({
  yatra,
  selected,
  onPress,
  compact,
}: {
  yatra: Yatra;
  selected: boolean;
  onPress: () => void;
  compact?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={[yatraStyles.card, selected && styles.optionOn]} accessibilityRole="button">
      <View style={yatraStyles.row}>
        <Text style={[yatraStyles.cardTitle, { flex: 1 }]}>{yatra.name}</Text>
        {compact ? <Text style={styles.link}>Change</Text> : <Pill label={STATUS_LABEL[yatra.status]} tone={STATUS_TONE[yatra.status]} />}
      </View>
      <Text style={yatraStyles.muted}>
        {[yatra.place, dateRange(yatra.start_date, yatra.end_date), `${rupees(yatra.fee_per_person)} per person`]
          .filter(Boolean)
          .join(" · ")}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stepper: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingVertical: spacing.md,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral[200],
  },
  stepItem: { alignItems: "center", gap: 4 },
  stepDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: colors.neutral[300],
    alignItems: "center",
    justifyContent: "center",
  },
  stepDotActive: { backgroundColor: colors.saffron[500], borderColor: colors.saffron[500] },
  stepNumber: { ...typography.label, color: colors.neutral[500] },
  stepNumberActive: { color: colors.neutral[0] },
  stepLabel: { ...typography.caption, color: colors.neutral[500] },
  stepLabelActive: { color: colors.text },
  link: { ...typography.bodyMedium, color: colors.saffron[600] },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.md,
    minHeight: 64,
  },
  optionOn: { borderColor: colors.saffron[500], backgroundColor: colors.saffron[50] },
  optionDone: { opacity: 0.6 },
  optionName: { ...typography.bodyMedium, color: colors.text },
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
  summaryRow: { flexDirection: "row", alignItems: "center", paddingVertical: spacing.xs },
  totalRow: { borderTopWidth: 1, borderTopColor: colors.neutral[200], marginTop: spacing.sm, paddingTop: spacing.sm },
  total: { ...typography.bodyMedium, color: colors.text },
});
