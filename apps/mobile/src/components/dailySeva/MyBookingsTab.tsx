import { FlatList, StyleSheet, Text, View } from "react-native";
import {
  useCancelDailySevaBooking,
  useDeleteDailySeva,
  useMyDailySevaBookings,
  type BookedSeva,
  type ScheduledSeva,
  useCan,
} from "@space-kharagpur/api";
import { colors, spacing, typography } from "@space-kharagpur/ui";
import { SHIFT_LABELS, formatShortDate, formatTimeRange } from "../../constants/dailySeva";
import { confirmDestructive } from "../../utils/confirm";
import { CONTENT_MAX_WIDTH, useDailySevaLayout } from "../../hooks/useDailySevaLayout";
import { useToast } from "../../hooks/useToast";
import { ToastBanner } from "../ToastBanner";
import { SevaCard } from "./SevaCard";
import { usePullToRefresh } from "../../hooks/usePullToRefresh";

/**
 * Every seva the devotee currently holds a slot for, today onward. Past
 * bookings fall off server-side (my_daily_seva_bookings filters on
 * seva_date >= current_date) — a day that's gone isn't a reservation.
 */
export function MyBookingsTab() {
  const refreshControl = usePullToRefresh();
  const layout = useDailySevaLayout();
  const canManage = useCan().can("manage_seva");
  const { data: bookings, isLoading, error } = useMyDailySevaBookings();
  const cancelBooking = useCancelDailySevaBooking();
  const deleteSeva = useDeleteDailySeva();
  // Same reason as ScheduleTab: Alert.alert is a no-op on web.
  const toast = useToast();

  const handleCancel = async (booking: BookedSeva) => {
    const confirmed = await confirmDestructive(
      "Cancel this booking?",
      `Your slot for "${booking.title}" on ${formatShortDate(booking.seva_date)} (${SHIFT_LABELS[booking.shift]} shift, ${formatTimeRange(booking.start_time, booking.end_time)}) goes back to the schedule for someone else.`,
    );
    if (!confirmed) return;
    cancelBooking.mutate(booking, {
      onSuccess: () => toast.show(`Cancelled — ${booking.title}`),
      onError: (cancelError) => {
        toast.show(cancelError instanceof Error ? cancelError.message : "Couldn't cancel. Please try again.");
      },
    });
  };

  const handleDelete = async (seva: ScheduledSeva) => {
    const confirmed = await confirmDestructive(
      "Delete this seva?",
      `"${seva.title}" will be removed from ${formatShortDate(seva.seva_date)} for everyone, including your own booking. This can't be undone.`,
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

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={styles.error}>Couldn't load your bookings. Check your connection and try again.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        refreshControl={refreshControl}
        data={bookings ?? []}
        keyExtractor={(item) => item.booking_id}
        style={styles.list}
        contentContainerStyle={[
          styles.listContent,
          { paddingHorizontal: layout.horizontalPadding },
        ]}
        ItemSeparatorComponent={() => <View style={styles.cardGap} />}
        ListHeaderComponent={
          (bookings?.length ?? 0) > 0 ? (
            <Text style={styles.count}>
              {bookings?.length} upcoming {bookings?.length === 1 ? "reservation" : "reservations"}
            </Text>
          ) : null
        }
        ListEmptyComponent={
          <View style={styles.centered}>
            <Text style={styles.emptyTitle}>
              {isLoading ? "Loading your bookings…" : "No bookings yet"}
            </Text>
            {!isLoading ? (
              <Text style={styles.emptyBody}>
                Pick a day on the Schedule tab and tap BOOK SEVA — whatever you reserve shows up here.
              </Text>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <SevaCard
            seva={item}
            variant="booking"
            isBusy={cancelBooking.isPending && cancelBooking.variables?.booking_id === item.booking_id}
            onCancel={handleCancel}
            onDelete={canManage ? handleDelete : undefined}
            isDeleting={deleteSeva.isPending && deleteSeva.variables?.id === item.id}
          />
        )}
      />

      <ToastBanner message={toast.message} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: 0,
    // Same content column as the schedule tab, so switching tabs doesn't
    // shift the layout on a wide window.
    width: "100%",
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: "center",
  },
  list: {
    flex: 1,
    minHeight: 0,
  },
  listContent: {
    paddingVertical: spacing.lg,
    paddingBottom: spacing.huge,
    flexGrow: 1,
  },
  cardGap: {
    height: spacing.md,
  },
  count: {
    ...typography.caption,
    color: colors.textBody,
    marginBottom: spacing.md,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.sm,
  },
  emptyTitle: {
    ...typography.h3,
    color: colors.primary,
  },
  emptyBody: {
    ...typography.body,
    color: colors.textBody,
    textAlign: "center",
  },
  error: {
    ...typography.body,
    color: colors.semantic.danger,
    textAlign: "center",
  },
});
