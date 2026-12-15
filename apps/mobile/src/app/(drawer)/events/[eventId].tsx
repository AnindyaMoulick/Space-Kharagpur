import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import {
  useEvent,
  useEventForms,
  useEventSummary,
  useFormResponseCounts,
  useCan,
  type EventForm,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { Button, Card, Centered, StatusPill, formStyles } from "../../../components/forms/ui";
import { EVENT_STATUS_LABEL } from "../../../constants/forms";
import { formatDateTime } from "../../../utils/dateTime";

export default function EventDetailScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const { can, canAny } = useCan();
  // Report viewers get the event and its numbers, read-only; forms are
  // manage_events only (RLS refuses them the forms table anyway).
  const canManage = can("manage_events");
  const canCheckIn = canAny(["manage_attendance", "manage_prasadam"]);
  const event = useEvent(eventId);
  const forms = useEventForms(canManage ? eventId : undefined);
  // Valid registrations, or feedback responses, per form.
  const counts = useFormResponseCounts(canManage ? forms.data : undefined);
  const summary = useEventSummary(eventId);

  if (!canAny(["manage_events", "view_event_reports"])) {
    return <Centered>You don’t have permission to see this event.</Centered>;
  }
  if (event.error) return <Centered>Couldn’t load this event: {event.error.message}</Centered>;
  if (!event.data) return <Centered>Loading…</Centered>;

  const e = event.data;
  const status = EVENT_STATUS_LABEL[e.status];
  const refreshing = event.isRefetching || forms.isRefetching || summary.isRefetching;
  const refresh = () => {
    event.refetch();
    if (canManage) {
      forms.refetch();
      counts.refetch();
    }
    summary.refetch();
  };

  return (
    <ScrollView
      style={formStyles.screen}
      contentContainerStyle={formStyles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      <Stack.Screen options={{ title: e.name }} />

      <Card>
        <View style={styles.row}>
          <Text style={styles.title}>{e.name}</Text>
          <StatusPill label={status.label} tone={status.tone} />
        </View>
        <Text style={styles.meta}>
          {formatDateTime(e.starts_at)} → {formatDateTime(e.ends_at)}
        </Text>
        {e.venue ? <Text style={styles.meta}>📍 {e.venue}</Text> : null}
        {e.capacity ? <Text style={styles.meta}>Capacity {e.capacity}</Text> : null}
        {e.reg_charge > 0 ? <Text style={styles.meta}>Charge ₹{e.reg_charge}</Text> : null}
        {e.description ? <Text style={styles.body}>{e.description}</Text> : null}
        {e.is_hidden ? <Text style={styles.warn}>Hidden from event lists</Text> : null}
        {e.status !== "published" ? (
          <Text style={styles.warn}>Forms only accept responses once the event is Published.</Text>
        ) : null}
        {canManage ? (
          <Button title="Edit event" variant="outline" onPress={() => router.push(`/events/edit?eventId=${e.id}`)} />
        ) : null}
      </Card>

      {summary.data ? (
        <Card>
          <Text style={styles.sectionTitle}>At a glance</Text>
          <View style={styles.stats}>
            <Stat label="Registered" value={summary.data.registrations} />
            <Stat label="Checked in" value={summary.data.checked_in} />
            <Stat label="Prasad served" value={summary.data.prasad_served} />
            <Stat label="Duplicates blocked" value={summary.data.duplicates} />
          </View>
          {canCheckIn ? (
            <Button
              title="Check in / serve prasad"
              onPress={() => router.push({ pathname: "/check-in", params: { eventId: e.id } })}
            />
          ) : null}
        </Card>
      ) : null}

      {canManage ? (
        <>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Forms</Text>
          </View>
          {(forms.data ?? []).map((form) => (
            <FormRow key={form.id} form={form} count={counts.data?.[form.id] ?? 0} />
          ))}
          {forms.data && forms.data.length === 0 ? (
            <Text style={styles.meta}>No forms yet. Create one to start taking registrations.</Text>
          ) : null}
          <Button title="+ New form" onPress={() => router.push(`/events/form-edit?eventId=${e.id}`)} />
        </>
      ) : null}
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function FormRow({ form, count }: { form: EventForm; count: number }) {
  const closedByDeadline = form.deadline != null && new Date(form.deadline) <= new Date();
  const open = form.status === "open" && !closedByDeadline;
  return (
    <View style={styles.formCard}>
      <View style={styles.row}>
        <Text style={styles.formTitle}>{form.title}</Text>
        <StatusPill label={open ? "Open" : closedByDeadline ? "Deadline passed" : "Closed"} tone={open ? "good" : "muted"} />
      </View>
      <Text style={styles.meta}>
        {count} Response{count === 1 ? "" : "s"}
        {form.deadline ? ` · closes ${formatDateTime(form.deadline)}` : ""}
      </Text>
      <View style={styles.actions}>
        <Pressable
          style={styles.action}
          onPress={() => router.push({ pathname: "/events/responses", params: { formId: form.id } })}
          accessibilityRole="button"
        >
          <Text style={styles.actionText}>View responses</Text>
        </Pressable>
        <Pressable
          style={styles.action}
          onPress={() => router.push(`/events/share?formId=${form.id}`)}
          accessibilityRole="button"
        >
          <Text style={styles.actionText}>Share / QR</Text>
        </Pressable>
        <Pressable
          style={styles.action}
          onPress={() => router.push(`/events/form-edit?formId=${form.id}`)}
          accessibilityRole="button"
        >
          <Text style={styles.actionText}>Edit form</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  title: { ...typography.h3, color: colors.text, flex: 1 },
  meta: { ...typography.caption, color: colors.neutral[600] },
  body: { ...typography.body, color: colors.neutral[700], marginTop: spacing.xs },
  warn: { ...typography.caption, color: "#8A5A00", marginTop: spacing.xs },
  sectionHeader: { marginTop: spacing.lg },
  sectionTitle: { ...typography.label, color: colors.neutral[600], textTransform: "uppercase", letterSpacing: 0.6 },
  stats: { flexDirection: "row", flexWrap: "wrap", marginTop: spacing.sm },
  stat: { width: "50%", paddingVertical: spacing.sm },
  statValue: { ...typography.h2, color: colors.text },
  statLabel: { ...typography.caption, color: colors.neutral[600] },
  formCard: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.lg,
    gap: 4,
  },
  formTitle: { ...typography.cardTitle, color: colors.text, flex: 1 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.sm },
  action: {
    flex: 1,
    alignItems: "center",
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.saffron[50],
  },
  actionText: { ...typography.label, color: colors.saffron[700] },
});
