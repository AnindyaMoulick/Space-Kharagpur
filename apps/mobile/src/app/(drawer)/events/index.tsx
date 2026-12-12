import { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useCan, useEvents, type AppEvent } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { Centered, StatusPill, SwitchRow } from "../../../components/forms/ui";
import { formatDateTime } from "../../../utils/dateTime";
import { EVENT_STATUS_LABEL } from "../../../constants/forms";

export default function EventsScreen() {
  const { can, canAny } = useCan();
  const canManage = can("manage_events");
  const [showHidden, setShowHidden] = useState(false);
  const { data: events, isLoading, error, refetch, isRefetching } = useEvents(showHidden);

  if (!canAny(["manage_events", "view_event_reports"])) {
    return <Centered>You don’t have permission to see events.</Centered>;
  }
  if (error) return <Centered>Couldn’t load events: {error.message}</Centered>;

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={events ?? []}
      keyExtractor={(item) => item.id}
      refreshing={isRefetching}
      onRefresh={refetch}
      ListHeaderComponent={
        <SwitchRow
          label="Show hidden events"
          hint="Test and old events you've hidden from every list."
          value={showHidden}
          onChange={setShowHidden}
        />
      }
      ListEmptyComponent={
        isLoading ? null : (
          <Text style={styles.empty}>
            {canManage ? "No events yet. Tap + at the top to create your first event." : "No events yet."}
          </Text>
        )
      }
      renderItem={({ item }) => <EventRow event={item} />}
    />
  );
}

function EventRow({ event }: { event: AppEvent }) {
  const status = EVENT_STATUS_LABEL[event.status];
  return (
    <Pressable
      onPress={() => router.push(`/events/${event.id}`)}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }, event.is_hidden && styles.hidden]}
      accessibilityRole="button"
    >
      <View style={styles.row}>
        <Text style={styles.title} numberOfLines={2}>
          {event.name}
        </Text>
        <StatusPill label={status.label} tone={status.tone} />
      </View>
      <Text style={styles.meta}>{formatDateTime(event.starts_at)}</Text>
      {event.venue ? <Text style={styles.meta}>{event.venue}</Text> : null}
      {event.is_hidden ? <Text style={styles.hiddenTag}>Hidden</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.huge },
  empty: { ...typography.body, color: colors.neutral[500], textAlign: "center", marginTop: spacing.xl },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.lg,
    gap: 4,
  },
  hidden: { opacity: 0.6 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  title: { ...typography.cardTitle, color: colors.text, flex: 1 },
  meta: { ...typography.caption, color: colors.neutral[600] },
  hiddenTag: { ...typography.label, color: colors.neutral[500] },
});
