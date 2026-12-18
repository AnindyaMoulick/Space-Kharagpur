import { useMemo, useState, type ReactNode } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import {
  safeDevoteeName,
  useDevotees,
  useYatras,
  type Devotee,
  type FamilyLink,
  type PaymentMode,
  type PaymentStatus,
  type Yatra,
  type YatraRegistration,
  type YatraRoomType,
  type YatraStatus,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { formatDateLabel } from "../homeContent/formParts";

// Shared pieces of the Yatra screens: who a registration is, formatting,
// the yatra picker, chips and avatars.

/** Shown wherever a value is missing. */
export const DASH = "—";

export function dash(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return DASH;
  const text = String(value).trim();
  return text ? text : DASH;
}

export function rupees(amount: number | null | undefined): string {
  const n = Number(amount ?? 0);
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

/** "Sat, 24 Oct 2026" from YYYY-MM-DD, or "—". */
export function formatDate(value: string | null | undefined): string {
  return value ? formatDateLabel(value) : DASH;
}

/** "24 Oct 2026" — no weekday, for compact rows. */
export function formatShortDate(value: string | null | undefined): string {
  return value ? formatDateLabel(value).replace(/^\w+, /, "") : DASH;
}

export function dateRange(start: string | null, end: string | null): string {
  if (!start && !end) return "Dates to be announced";
  if (!end || end === start) return formatShortDate(start ?? end);
  if (!start) return formatShortDate(end);
  return `${formatShortDate(start)} – ${formatShortDate(end)}`;
}

/** Whole years since a YYYY-MM-DD birth date, or null. */
export function ageFrom(dob: string | null | undefined): number | null {
  if (!dob) return null;
  const [y, m, d] = dob.split("-").map(Number) as [number, number, number];
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1;
  return age >= 0 ? age : null;
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function isPastYatra(y: Yatra): boolean {
  if (y.status === "completed") return true;
  const last = y.end_date ?? y.start_date;
  return Boolean(last && last < todayIso());
}

export const STATUS_LABEL: Record<YatraStatus, string> = { open: "Open", closed: "Closed", completed: "Completed" };
export const STATUS_TONE: Record<YatraStatus, Tone> = { open: "good", closed: "warn", completed: "muted" };
export const PAYMENT_LABEL: Record<PaymentStatus, string> = { paid: "Paid", partial: "Partial", pending: "Pending" };
export const PAYMENT_TONE: Record<PaymentStatus, Tone> = { paid: "good", partial: "warn", pending: "bad" };
export const MODE_LABEL: Record<PaymentMode, string> = { cash: "Cash", upi: "UPI", other: "Other" };
export const ROOM_TYPE_LABEL: Record<YatraRoomType, string> = { male: "Male", female: "Female", family: "Family" };
export const GENDER_LABEL = { male: "Male", female: "Female" } as const;

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

/** One registered person, with their profile fields resolved. */
export type Person = {
  registration: YatraRegistration;
  id: string;
  name: string;
  gender: "male" | "female" | null;
  mobile: string | null;
  avatarUrl: string | null;
  dateOfBirth: string | null;
  spiritualGuide: string | null;
  aadhaarNumber: string | null;
  /** A basic family member (no app login). */
  isMember: boolean;
  relation: string | null;
  familyHeadId: string | null;
  /** The family this person was registered with, by its head's name. */
  familyName: string;
};

export function buildPeople(
  registrations: YatraRegistration[],
  familyLinks: Record<string, FamilyLink>,
  devoteesById: Map<string, Devotee>,
  aadhaarByDevoteeId: Record<string, string | null> = {},
): Person[] {
  return registrations
    .map((r): Person => {
      const head = r.family_head_id ? devoteesById.get(r.family_head_id) : undefined;
      const familyName = head ? safeDevoteeName(head) : DASH;
      if (r.devotee_id) {
        const d = devoteesById.get(r.devotee_id);
        return {
          registration: r,
          id: r.id,
          name: d ? safeDevoteeName(d) : "Unknown devotee",
          gender: d?.gender ?? null,
          mobile: d?.mobile ?? null,
          avatarUrl: d?.avatar_url ?? null,
          dateOfBirth: d?.date_of_birth ?? null,
          spiritualGuide: d?.spiritual_guide ?? null,
          aadhaarNumber: aadhaarByDevoteeId[r.devotee_id] ?? null,
          isMember: false,
          relation: null,
          familyHeadId: r.family_head_id,
          familyName,
        };
      }
      const f = r.family_link_id ? familyLinks[r.family_link_id] : undefined;
      return {
        registration: r,
        id: r.id,
        name: f?.name?.trim() || "Family member",
        gender: f?.gender ?? null,
        mobile: head?.mobile ?? null,
        avatarUrl: null,
        dateOfBirth: f?.date_of_birth ?? null,
        spiritualGuide: null,
        aadhaarNumber: f?.aadhaar_number ?? null,
        isMember: true,
        relation: f?.relation ?? null,
        familyHeadId: r.family_head_id,
        familyName,
      };
    })
    .sort((a, b) => a.familyName.localeCompare(b.familyName) || a.name.localeCompare(b.name));
}

export function useDevoteeMap(): Map<string, Devotee> {
  const { data } = useDevotees();
  return useMemo(() => new Map((data ?? []).map((d) => [d.id, d])), [data]);
}

// ---------------------------------------------------------------------------
// Picking a yatra
// ---------------------------------------------------------------------------

/**
 * The yatra a screen works on: `?yatraId=` when given, else the next open
 * one, else the newest. Changeable with <YatraPicker>.
 */
export function useSelectedYatra() {
  const params = useLocalSearchParams<{ yatraId?: string }>();
  const { data: yatras, isLoading, error } = useYatras();
  const [picked, setYatraId] = useState<string | undefined>(undefined);

  const fallback = useMemo(() => {
    if (!yatras?.length) return undefined;
    const open = yatras.filter((y) => y.status === "open" && !isPastYatra(y));
    return (open[open.length - 1] ?? yatras[0])?.id;
  }, [yatras]);

  const yatraId = picked ?? params.yatraId ?? fallback;
  const yatra = yatras?.find((y) => y.id === yatraId);
  return { yatras: yatras ?? [], yatra, yatraId: yatra?.id, setYatraId, isLoading, error };
}

export function YatraPicker({
  yatras,
  value,
  onChange,
}: {
  yatras: Yatra[];
  value: string | undefined;
  onChange: (id: string) => void;
}) {
  if (!yatras.length) return null;
  return (
    <View>
      <Text style={styles.pickerLabel}>Yatra</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {yatras.map((y) => (
          <Chip key={y.id} label={y.name} selected={y.id === value} onPress={() => onChange(y.id)} />
        ))}
      </ScrollView>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Small UI pieces
// ---------------------------------------------------------------------------

export type Tone = "good" | "muted" | "warn" | "bad";

const TONES: Record<Tone, { bg: string; fg: string }> = {
  good: { bg: "#DFF5E3", fg: "#1E6B34" },
  muted: { bg: colors.neutral[100], fg: colors.neutral[600] },
  warn: { bg: "#FFF1D6", fg: "#8A5A00" },
  bad: { bg: "#FBE0DC", fg: "#9B2C1E" },
};

export function Pill({ label, tone }: { label: string; tone: Tone }) {
  return (
    <View style={[styles.pill, { backgroundColor: TONES[tone].bg }]}>
      <Text style={[styles.pillText, { color: TONES[tone].fg }]}>{label}</Text>
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A row of single-choice chips; `null` value = "All". */
export function FilterChips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label?: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T | null) => void;
}) {
  return (
    <View>
      {label ? <Text style={styles.pickerLabel}>{label}</Text> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        <Chip label="All" selected={value === null} onPress={() => onChange(null)} />
        {options.map((o) => (
          <Chip key={o.value} label={o.label} selected={value === o.value} onPress={() => onChange(o.value)} />
        ))}
      </ScrollView>
    </View>
  );
}

export function SummaryChips({ items }: { items: { label: string; value: number | string; tone?: Tone }[] }) {
  return (
    <View style={styles.summaryRow}>
      {items.map((item) => (
        <View
          key={item.label}
          style={[styles.summaryChip, item.tone && { backgroundColor: TONES[item.tone].bg }]}
        >
          <Text style={[styles.summaryValue, item.tone && { color: TONES[item.tone].fg }]}>{item.value}</Text>
          <Text style={[styles.summaryLabel, item.tone && { color: TONES[item.tone].fg }]}>{item.label}</Text>
        </View>
      ))}
    </View>
  );
}

export function Avatar({ uri, name, size = 40 }: { uri: string | null; name: string; size?: number }) {
  const style = { width: size, height: size, borderRadius: size / 2 };
  if (uri) return <Image source={{ uri }} style={[styles.avatar, style]} />;
  return (
    <View style={[styles.avatar, styles.avatarEmpty, style]}>
      <Text style={[styles.avatarLetter, { fontSize: size * 0.42 }]}>{name.trim().charAt(0).toUpperCase() || "?"}</Text>
    </View>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionTitle}>{children}</Text>
      {right}
    </View>
  );
}

/** A person with photo, name and a detail line; `right` for pills/buttons. */
export function PersonRow({
  person,
  detail,
  right,
  onPress,
  selected,
}: {
  person: Pick<Person, "name" | "avatarUrl">;
  detail?: string;
  right?: ReactNode;
  onPress?: () => void;
  selected?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.personRow, selected && styles.personRowSelected, pressed && onPress && styles.pressed]}
    >
      <Avatar uri={person.avatarUrl} name={person.name} />
      <View style={{ flex: 1 }}>
        <Text style={styles.personName} numberOfLines={1}>
          {person.name}
        </Text>
        {detail ? (
          <Text style={styles.personDetail} numberOfLines={2}>
            {detail}
          </Text>
        ) : null}
      </View>
      {right}
    </Pressable>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <Text style={styles.empty}>{children}</Text>;
}

export const yatraStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.huge },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.lg,
    gap: spacing.xs,
  },
  cardTitle: { ...typography.h3, color: colors.text },
  body: { ...typography.body, color: colors.text },
  muted: { ...typography.caption, color: colors.neutral[500] },
  warning: { ...typography.caption, color: colors.semantic.danger },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  search: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  smallButton: {
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.saffron[500],
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
  smallButtonText: { ...typography.label, color: colors.saffron[600] },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)", justifyContent: "flex-end" },
  modalSheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    maxHeight: "88%",
  },
  modalContent: { padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.huge },
});

const styles = StyleSheet.create({
  pickerLabel: { ...typography.label, color: colors.neutral[600], marginBottom: spacing.xs },
  chipRow: { gap: spacing.sm, paddingRight: spacing.lg },
  chip: {
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 40,
    justifyContent: "center",
    maxWidth: 240,
  },
  chipSelected: { backgroundColor: colors.saffron[500], borderColor: colors.saffron[500] },
  chipText: { ...typography.label, color: colors.text },
  chipTextSelected: { color: colors.neutral[0] },
  pill: { alignSelf: "flex-start", borderRadius: radii.full, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  pillText: { ...typography.label, fontSize: 11 },
  summaryRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  summaryChip: {
    minWidth: 64,
    flexGrow: 1,
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  summaryValue: { ...typography.h3, color: colors.text, fontVariant: ["lining-nums", "tabular-nums"] },
  summaryLabel: { ...typography.caption, color: colors.neutral[600] },
  avatar: { backgroundColor: colors.neutral[200] },
  avatarEmpty: { alignItems: "center", justifyContent: "center" },
  avatarLetter: { ...typography.bodyMedium, color: colors.neutral[600] },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: spacing.sm },
  sectionTitle: { ...typography.h3, color: colors.primary },
  personRow: {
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
  personRowSelected: { borderColor: colors.saffron[500], backgroundColor: colors.saffron[50] },
  pressed: { opacity: 0.7 },
  personName: { ...typography.bodyMedium, color: colors.text },
  personDetail: { ...typography.caption, color: colors.neutral[500] },
  empty: { ...typography.body, color: colors.neutral[500], textAlign: "center", paddingVertical: spacing.lg },
});
