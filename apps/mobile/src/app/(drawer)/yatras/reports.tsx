import { useMemo, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import {
  useCan,
  useDevoteeIdProofs,
  useYatraLogistics,
  useYatraRegistrations,
  type PaymentStatus,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";
import {
  buildPeople,
  dateRange,
  Empty,
  FilterChips,
  useDevoteeMap,
  useSelectedYatra,
  YatraPicker,
  yatraStyles,
} from "../../../components/yatra/shared";
import {
  buildReport,
  printReport,
  REPORT_TYPES,
  reportFileName,
  reportToCsv,
  reportToHtml,
  reportToText,
  type ReportType,
} from "../../../utils/yatraReports";
import { saveCsv } from "../../../utils/formResponsesCsv";

function notify(title: string, message: string) {
  if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

type Gender = "male" | "female";

export default function ReportsScreen() {
  const refreshControl = usePullToRefresh();
  const canManage = useCan().can("manage_yatras");
  const { yatras, yatra, yatraId, setYatraId } = useSelectedYatra();
  const { data: regs, isLoading } = useYatraRegistrations(yatraId);
  const { data: logistics } = useYatraLogistics(yatraId);
  const devoteesById = useDevoteeMap();

  const [type, setType] = useState<ReportType>("registrations");
  const [gender, setGender] = useState<Gender | null>(null);
  const [payment, setPayment] = useState<PaymentStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const devoteeIds = useMemo(
    () => (regs?.registrations ?? []).map((r) => r.devotee_id).filter((id): id is string => Boolean(id)),
    [regs],
  );
  const { data: aadhaarByDevoteeId } = useDevoteeIdProofs(devoteeIds, canManage);

  const report = useMemo(() => {
    const people = buildPeople(regs?.registrations ?? [], regs?.familyLinks ?? {}, devoteesById, aadhaarByDevoteeId).filter(
      (p) => (!gender || p.gender === gender) && (!payment || p.registration.payment_status === payment),
    );
    const roomOf = new Map((logistics?.assignments ?? []).map((a) => [a.registration_id, a.room_id]));
    return buildReport({
      type,
      people,
      rooms: logistics?.rooms ?? [],
      roomOf,
      tickets: logistics?.tickets ?? [],
      passengers: logistics?.passengers ?? [],
    });
  }, [regs, logistics, devoteesById, aadhaarByDevoteeId, type, gender, payment]);

  if (!canManage) return <Empty>Only yatra organisers can see reports.</Empty>;

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      notify("Couldn't share", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const shareWhatsApp = () =>
    run(async () => {
      if (!yatra) return;
      const message = reportToText(report, yatra);
      if (Platform.OS === "web") {
        window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank");
        return;
      }
      await Share.share({ message });
    });

  const downloadCsv = () =>
    run(async () => {
      if (!yatra) return;
      const result = await saveCsv(reportFileName(report, yatra, "csv"), reportToCsv(report, yatra));
      if (result === "saved" && Platform.OS === "android") notify("Saved", "The CSV is in the folder you chose. Open it in Excel or Google Sheets.");
    });

  const print = () =>
    run(async () => {
      if (!yatra) return;
      await printReport(reportToHtml(report, yatra), reportFileName(report, yatra, "html"));
    });

  return (
    <ScrollView style={yatraStyles.screen} contentContainerStyle={yatraStyles.content} refreshControl={refreshControl}>
      <YatraPicker yatras={yatras} value={yatraId} onChange={setYatraId} />
      <FilterChips
        label="Report"
        value={type}
        onChange={(v) => setType(v ?? "registrations")}
        options={REPORT_TYPES}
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

      <View style={styles.actions}>
        <ActionButton label="Share to WhatsApp" icon="💬" onPress={shareWhatsApp} disabled={!yatra || busy} />
        <ActionButton label="Download CSV" icon="⬇️" onPress={downloadCsv} disabled={!yatra || busy} />
        <ActionButton label="Print view" icon="🖨️" onPress={print} disabled={!yatra || busy} />
      </View>
      {Platform.OS !== "web" ? (
        <Text style={yatraStyles.muted}>
          Print view opens the report in the share sheet: choose Chrome (or Safari), then Print › Save as PDF.
        </Text>
      ) : null}

      {isLoading ? <Empty>Loading…</Empty> : null}
      {!yatra && !isLoading ? <Empty>No yatras yet.</Empty> : null}

      {yatra ? (
        // The on-screen report itself: plain, printer-like layout.
        <View style={styles.paper}>
          <Text style={styles.paperTitle}>{yatra.name}</Text>
          <Text style={styles.paperSub}>{[yatra.place, dateRange(yatra.start_date, yatra.end_date)].filter(Boolean).join(" · ")}</Text>
          <Text style={styles.reportTitle}>{report.title}</Text>
          <Text style={styles.summary}>{report.summary.join("  ·  ")}</Text>
          {report.sections.map((s, si) => (
            <View key={`${si}-${s.heading ?? ""}`} style={{ marginTop: spacing.md }}>
              {s.heading ? <Text style={styles.sectionHeading}>{s.heading}</Text> : null}
              <ScrollView horizontal showsHorizontalScrollIndicator>
                <View>
                  <View style={[styles.tr, styles.th]}>
                    {s.columns.map((c, i) => (
                      <Text key={c} style={[styles.cell, styles.headCell, { width: colWidth(c, i) }]}>
                        {c}
                      </Text>
                    ))}
                  </View>
                  {s.rows.length ? (
                    s.rows.map((row, ri) => (
                      <View key={ri} style={[styles.tr, ri % 2 === 1 && styles.zebra]}>
                        {row.map((cell, i) => (
                          <Text key={i} style={[styles.cell, { width: colWidth(s.columns[i] ?? "", i) }]}>
                            {cell}
                          </Text>
                        ))}
                      </View>
                    ))
                  ) : (
                    <Text style={[styles.cell, { color: "#666" }]}>None</Text>
                  )}
                </View>
              </ScrollView>
              {s.footer ? <Text style={styles.footer}>{s.footer}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

function colWidth(column: string, index: number): number {
  if (column === "#") return 36;
  if (index === 0 || column === "Name" || column === "Family" || column === "Spiritual Guide") return 150;
  if (column === "Mobile" || column === "Aadhaar") return 130;
  return 90;
}

function ActionButton({ label, icon, onPress, disabled }: { label: string; icon: string; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.action, (pressed || disabled) && { opacity: 0.6 }]}
    >
      <Text style={styles.actionIcon}>{icon}</Text>
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: "row", gap: spacing.sm },
  action: {
    flex: 1,
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.saffron[300],
    paddingVertical: spacing.md,
    minHeight: 72,
    justifyContent: "center",
  },
  actionIcon: { fontSize: 22 },
  actionLabel: { ...typography.label, color: colors.saffron[700], textAlign: "center" },
  paper: { backgroundColor: "#FFFFFF", borderRadius: radii.md, padding: spacing.lg, borderWidth: 1, borderColor: "#DDD" },
  paperTitle: { ...typography.h3, color: "#111" },
  paperSub: { ...typography.caption, color: "#444" },
  reportTitle: { ...typography.bodyMedium, color: "#111", marginTop: spacing.md },
  summary: { ...typography.caption, color: "#333", marginTop: 2 },
  sectionHeading: { ...typography.label, color: "#111", marginBottom: spacing.xs },
  tr: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#BBB" },
  th: { backgroundColor: "#EEE" },
  zebra: { backgroundColor: "#FAFAFA" },
  cell: { ...typography.caption, color: "#111", paddingVertical: 6, paddingHorizontal: 4 },
  headCell: { fontWeight: "700" },
  footer: { ...typography.caption, color: "#444", marginTop: 4 },
});
