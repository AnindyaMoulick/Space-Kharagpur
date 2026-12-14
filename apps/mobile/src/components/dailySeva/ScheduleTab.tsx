import { useMemo, useState } from "react";
import { Pressable, SectionList, StyleSheet, Text, View } from "react-native";
import {
  useBookDailySeva,
  useDeleteDailySeva,
  useSevasForDate,
  type ScheduledSeva,
  useCan,
} from "@space-kharagpur/api";
import { colors, shadows, spacing, typography } from "@space-kharagpur/ui";
import { SHIFTS, formatFullDate } from "../../constants/dailySeva";
import { confirmDestructive } from "../../utils/confirm";
import { CONTENT_MAX_WIDTH, useDailySevaLayout } from "../../hooks/useDailySevaLayout";
import { useToast } from "../../hooks/useToast";
import { ToastBanner } from "../ToastBanner";
import { AddSevaModal } from "./AddSevaModal";
import { DateRibbon } from "./DateRibbon";
import { SevaCard } from "./SevaCard";
import { usePullToRefresh } from "../../hooks/usePullToRefresh";

type Props = {
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
};

/**
 * The schedule half of the Daily Seva screen: pick a day on the ribbon, see
 * that day's sevas grouped under the three fixed shift headers.
 *
 * All three headers always render, empty or not — a missing MID-DAY SHIFT
 * would read as "the section failed to load" rather than "nothing is
 * scheduled then", and for an admin the empty state is where they'd tap Add.
 */
export function ScheduleTab({ selectedDate, onSelectDate }: Props) {
  const refreshControl = usePullToRefresh();
  const layout = useDailySevaLayout();
  const canManage = useCan().can("manage_seva");
  const { data: sevas, isLoading, error } = useSevasForDate(selectedDate);
  const bookSeva = useBookDailySeva();
  const deleteSeva = useDeleteDailySeva();
  const [isAddOpen, setIsAddOpen] = useState(false);
  // Not Alert.alert — it's a hard no-op on react-native-web (see
  // utils/confirm.ts), which would make every failure here invisible in the
  // browser build.
  const toast = useToast();

  const sections = useMemo(
    () =>
      SHIFTS.map((shift) => ({
        ...shift,
        data: (sevas ?? []).filter((seva) => seva.shift === shift.key),
      })),
    [sevas],
  );

  const handleBook = (seva: ScheduledSeva) => {
    bookSeva.mutate(seva, {
      onSuccess: () => toast.show(`Booked — ${seva.title}`),
      onError: (bookError) => {
        // The server is the authority on "full" and "already booked" — it
        // re-checks under a row lock — so its message is what's shown rather
        // than a guess made from the cached counts.
        toast.show(bookError instanceof Error ? bookError.message : "Couldn't book. Please try again.");
      },
    });
  };

  const handleDelete = async (seva: ScheduledSeva) => {
    const confirmed = await confirmDestructive(
      "Delete this seva?",
      `"${seva.title}" will be removed from ${formatFullDate(seva.seva_date)} for everyone, and any devotee who booked it will lose their slot. This can't be undone.`,
    );
    if (!confirmed) return;
    deleteSeva.mutate(
      { id: seva.id, seva_date: seva.seva_date },
      {
        onSuccess: () => toast.show(`Deleted — ${seva.title}`),
        onError: (deleteError) => {
          toast.show(
            deleteError instanceof Error ? deleteError.message : "Couldn't delete. Please try again.",
          );
        },
      },
    );
  };

  return (
    <View style={styles.container}>
      {/* Fixed region. flexShrink: 0 is what makes the date strip's size a
          function of the window only — never of how many seva cards the list
          below happens to be holding. */}
      <View style={styles.headerBlock}>
        <DateRibbon selectedDate={selectedDate} onSelectDate={onSelectDate} />
        <Text style={[styles.fullDate, { paddingHorizontal: layout.horizontalPadding }]}>
          {formatFullDate(selectedDate)}
        </Text>
      </View>

      {/* The one flexible region: it takes whatever height is left and
          scrolls inside it. minHeight: 0 is what lets it shrink to that
          leftover on web instead of growing to fit its content and pressing
          on its sibling. */}
      <View style={styles.listWrapper}>
        <SectionList
          refreshControl={refreshControl}
          sections={sections}
          keyExtractor={(item) => item.id}
          style={styles.list}
          contentContainerStyle={[styles.listContent, { paddingHorizontal: layout.horizontalPadding }]}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{section.label}</Text>
              <Text style={styles.sectionWindow}>({section.window})</Text>
            </View>
          )}
          renderSectionFooter={({ section }) =>
            section.data.length === 0 ? (
              <Text style={styles.emptyShift}>
                {isLoading ? "Loading…" : "No seva scheduled for this shift."}
              </Text>
            ) : null
          }
          renderItem={({ item }) => (
            <SevaCard
              seva={item}
              variant="schedule"
              isBusy={bookSeva.isPending && bookSeva.variables?.id === item.id}
              onBook={handleBook}
              onDelete={canManage ? handleDelete : undefined}
              isDeleting={deleteSeva.isPending && deleteSeva.variables?.id === item.id}
            />
          )}
          ItemSeparatorComponent={() => <View style={styles.cardGap} />}
          ListHeaderComponent={
            error ? (
              <Text style={styles.error}>
                Couldn't load this day's schedule. Check your connection and reopen the screen.
              </Text>
            ) : null
          }
        />
      </View>

      {canManage ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add seva"
          onPress={() => setIsAddOpen(true)}
          style={({ pressed }) => [
            styles.fab,
            // Tracks the content column rather than the window edge, so on a
            // wide desktop the button stays beside the schedule instead of
            // stranded in the margin.
            { right: (layout.width - layout.contentWidth) / 2 + layout.horizontalPadding },
            pressed && styles.fabPressed,
          ]}
        >
          <Text style={styles.fabIcon}>+</Text>
        </Pressable>
      ) : null}

      <AddSevaModal
        visible={isAddOpen}
        sevaDate={selectedDate}
        onClose={() => setIsAddOpen(false)}
        onAdded={(title) => toast.show(`Added — ${title}`)}
      />

      <ToastBanner message={toast.message} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    // Without minHeight: 0 a flex column on web refuses to size its children
    // below their content, which is the whole shrink bug in one property.
    minHeight: 0,
    alignItems: "center",
  },
  headerBlock: {
    // The date strip's region: sized by its own content, never compressed by
    // the list. flexGrow: 0 stops it stealing leftover space, flexShrink: 0
    // stops the list taking space back off it.
    flexGrow: 0,
    flexShrink: 0,
    width: "100%",
    maxWidth: CONTENT_MAX_WIDTH,
  },
  listWrapper: {
    flex: 1,
    minHeight: 0,
    width: "100%",
    maxWidth: CONTENT_MAX_WIDTH,
  },
  list: {
    flex: 1,
    minHeight: 0,
  },
  fullDate: {
    ...typography.caption,
    color: colors.textBody,
    paddingBottom: spacing.sm,
  },
  listContent: {
    paddingBottom: spacing.huge,
  },
  sectionHeader: {
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  sectionTitle: {
    ...typography.sectionHeader,
    color: colors.primary,
  },
  sectionWindow: {
    ...typography.caption,
    color: colors.textBody,
  },
  emptyShift: {
    ...typography.caption,
    color: colors.textBody,
    fontStyle: "italic",
    paddingVertical: spacing.sm,
  },
  error: {
    ...typography.body,
    color: colors.semantic.danger,
    paddingTop: spacing.md,
  },
  fab: {
    position: "absolute",
    bottom: spacing.lg,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.saffron[500],
    alignItems: "center",
    justifyContent: "center",
    ...shadows.floating,
  },
  fabPressed: {
    backgroundColor: colors.saffron[600],
  },
  fabIcon: {
    color: colors.surface,
    fontSize: 30,
    lineHeight: 34,
  },
  cardGap: {
    height: spacing.md,
  },
});
