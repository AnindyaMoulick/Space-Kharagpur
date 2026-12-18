import { useMemo, useState } from "react";
import { FlatList, Text, TextInput, View } from "react-native";
import {
  formatAadhaarNumber,
  useCan,
  useDevoteeIdProofs,
  useYatraRegistrations,
  type PaymentStatus,
} from "@space-kharagpur/api";
import { colors, spacing } from "@space-kharagpur/ui";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";
import { PaymentModal } from "../../../components/yatra/PaymentModal";
import {
  ageFrom,
  buildPeople,
  dash,
  Empty,
  FilterChips,
  GENDER_LABEL,
  PAYMENT_LABEL,
  PAYMENT_TONE,
  PersonRow,
  Pill,
  rupees,
  SummaryChips,
  useDevoteeMap,
  useSelectedYatra,
  YatraPicker,
  yatraStyles,
  type Person,
} from "../../../components/yatra/shared";

type Gender = "male" | "female";

export default function RegistrationListScreen() {
  const refreshControl = usePullToRefresh();
  const canManage = useCan().can("manage_yatras");
  const { yatras, yatraId, setYatraId } = useSelectedYatra();
  const { data, isLoading } = useYatraRegistrations(yatraId);
  const devoteesById = useDevoteeMap();

  const [query, setQuery] = useState("");
  const [gender, setGender] = useState<Gender | null>(null);
  const [payment, setPayment] = useState<PaymentStatus | null>(null);
  const [family, setFamily] = useState<string | null>(null);
  const [editing, setEditing] = useState<Person | null>(null);

  const devoteeIds = useMemo(
    () => (data?.registrations ?? []).map((r) => r.devotee_id).filter((id): id is string => Boolean(id)),
    [data],
  );
  const { data: aadhaarByDevoteeId } = useDevoteeIdProofs(devoteeIds, canManage);

  const people = useMemo(
    () => buildPeople(data?.registrations ?? [], data?.familyLinks ?? {}, devoteesById, aadhaarByDevoteeId),
    [data, devoteesById, aadhaarByDevoteeId],
  );

  const families = useMemo(() => {
    const seen = new Map<string, string>();
    for (const p of people) if (p.familyHeadId) seen.set(p.familyHeadId, p.familyName);
    return [...seen.entries()].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [people]);

  const filtered = people.filter((p) => {
    const q = query.trim().toLowerCase();
    if (q && !p.name.toLowerCase().includes(q) && !(p.mobile ?? "").includes(q) && !p.familyName.toLowerCase().includes(q)) {
      return false;
    }
    if (gender && p.gender !== gender) return false;
    if (payment && p.registration.payment_status !== payment) return false;
    if (family && p.familyHeadId !== family) return false;
    return true;
  });

  if (!canManage) return <Empty>Only yatra organisers can see the registration list.</Empty>;

  const count = (fn: (p: Person) => boolean) => people.filter(fn).length;

  return (
    <>
      <FlatList
        style={yatraStyles.screen}
        contentContainerStyle={yatraStyles.content}
        refreshControl={refreshControl}
        data={filtered}
        keyExtractor={(p) => p.id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            <YatraPicker yatras={yatras} value={yatraId} onChange={setYatraId} />
            <SummaryChips
              items={[
                { label: "Total", value: people.length },
                { label: "Male", value: count((p) => p.gender === "male") },
                { label: "Female", value: count((p) => p.gender === "female") },
                { label: "Paid", value: count((p) => p.registration.payment_status === "paid"), tone: "good" },
                { label: "Pending", value: count((p) => p.registration.payment_status !== "paid"), tone: "bad" },
              ]}
            />
            <TextInput
              style={yatraStyles.search}
              value={query}
              onChangeText={setQuery}
              placeholder="Search name, mobile or family"
              placeholderTextColor={colors.neutral[400]}
            />
            <FilterChips
              label="Gender"
              value={gender}
              onChange={setGender}
              options={[
                { value: "male", label: "Male" },
                { value: "female", label: "Female" },
              ]}
            />
            <FilterChips
              label="Payment"
              value={payment}
              onChange={setPayment}
              options={[
                { value: "paid", label: "Paid" },
                { value: "partial", label: "Partial" },
                { value: "pending", label: "Pending" },
              ]}
            />
            {families.length > 1 ? <FilterChips label="Family" value={family} onChange={setFamily} options={families} /> : null}
            <Text style={yatraStyles.muted}>
              Showing {filtered.length} of {people.length}. Tap a person to update payment.
            </Text>
          </View>
        }
        ListEmptyComponent={
          isLoading ? <Empty>Loading…</Empty> : <Empty>{yatraId ? "No registrations match." : "No yatras yet."}</Empty>
        }
        renderItem={({ item: p }) => {
          const age = ageFrom(p.dateOfBirth);
          return (
            <PersonRow
              person={p}
              onPress={() => setEditing(p)}
              detail={[
                p.gender ? GENDER_LABEL[p.gender] : dash(null),
                age != null ? `${age} yrs` : null,
                dash(p.mobile),
                p.aadhaarNumber ? `Aadhaar: ${formatAadhaarNumber(p.aadhaarNumber)}` : null,
                `Family: ${p.familyName}`,
                p.relation ? p.relation : null,
                `Guide: ${dash(p.spiritualGuide)}`,
              ]
                .filter(Boolean)
                .join(" · ")}
              right={
                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  <Pill label={PAYMENT_LABEL[p.registration.payment_status]} tone={PAYMENT_TONE[p.registration.payment_status]} />
                  <Text style={yatraStyles.muted}>
                    {rupees(p.registration.amount_paid)}/{rupees(p.registration.amount_due)}
                  </Text>
                </View>
              }
            />
          );
        }}
      />
      <PaymentModal person={editing} onClose={() => setEditing(null)} />
    </>
  );
}
