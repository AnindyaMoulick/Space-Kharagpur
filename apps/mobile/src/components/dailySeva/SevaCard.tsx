import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ScheduledSeva } from "@space-kharagpur/api";
import { colors, radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import {
  CATEGORY_LABELS,
  ELIGIBILITY_COLORS,
  ELIGIBILITY_LABELS,
  STATUS_STYLES,
  formatShortDate,
  formatTimeRange,
  sevaStatus,
} from "../../constants/dailySeva";

/**
 * Generic over the seva row so My Bookings' handlers receive the BookedSeva
 * they were handed (booking_id and all) rather than a widened ScheduledSeva
 * they'd have to cast back.
 */
type Props<T extends ScheduledSeva> = {
  seva: T;
  /**
   * "schedule" shows BOOK SEVA / BOOKED; "booking" shows Cancel Booking and
   * the seva's date, since My Bookings spans days. One card component either
   * way so a seva looks the same wherever a devotee meets it.
   */
  variant: "schedule" | "booking";
  isBusy?: boolean;
  onBook?: (seva: T) => void;
  onCancel?: (seva: T) => void;
  /** Admin-only, and offered on both variants — an admin may remove a seva at any time. */
  onDelete?: (seva: T) => void;
  isDeleting?: boolean;
};

export function SevaCard<T extends ScheduledSeva>({
  seva,
  variant,
  isBusy,
  onBook,
  onCancel,
  onDelete,
  isDeleting,
}: Props<T>) {
  const status = sevaStatus(seva);
  const statusStyle = STATUS_STYLES[status];
  const eligibilityStyle = ELIGIBILITY_COLORS[seva.eligibility];
  const isFull = status === "full";
  const fillRatio = Math.min(1, seva.slots_booked / seva.capacity);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>{seva.title}</Text>
          <Text style={styles.subcategory}>{seva.subcategory ?? CATEGORY_LABELS[seva.category]}</Text>
        </View>
        <View style={[styles.statusTag, { backgroundColor: statusStyle.background }]}>
          <Text style={[styles.statusTagText, { color: statusStyle.text }]}>{statusStyle.label}</Text>
        </View>
      </View>

      <Text style={styles.time}>
        {variant === "booking" ? `${formatShortDate(seva.seva_date)} · ` : ""}
        {formatTimeRange(seva.start_time, seva.end_time)}
      </Text>

      <View style={styles.slotsRow}>
        <Text style={styles.slots}>
          {seva.slots_booked}/{seva.capacity} slots filled
        </Text>
        <View style={[styles.badge, { backgroundColor: eligibilityStyle.background }]}>
          <Text style={[styles.badgeText, { color: eligibilityStyle.text }]}>
            {ELIGIBILITY_LABELS[seva.eligibility]}
          </Text>
        </View>
      </View>

      <View style={styles.meter}>
        <View
          style={[
            styles.meterFill,
            { width: `${fillRatio * 100}%`, backgroundColor: isFull ? colors.neutral[300] : colors.saffron[500] },
          ]}
        />
      </View>

      {variant === "schedule" ? (
        <Pressable
          accessibilityRole="button"
          // Booked and full both land on a disabled button, but they aren't
          // the same state: booked is "you already have this slot", full is
          // "someone else does". The label is what tells them apart.
          disabled={seva.is_booked_by_me || isFull || isBusy}
          onPress={() => onBook?.(seva)}
          style={({ pressed }) => [
            styles.primaryButton,
            (seva.is_booked_by_me || isFull) && styles.primaryButtonDisabled,
            pressed && styles.primaryButtonPressed,
          ]}
        >
          <Text
            style={[
              styles.primaryButtonText,
              (seva.is_booked_by_me || isFull) && styles.primaryButtonTextDisabled,
            ]}
          >
            {seva.is_booked_by_me ? "BOOKED" : isFull ? "FULLY BOOKED" : isBusy ? "BOOKING…" : "BOOK SEVA"}
          </Text>
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="button"
          disabled={isBusy}
          onPress={() => onCancel?.(seva)}
          style={({ pressed }) => [styles.cancelButton, pressed && styles.cancelButtonPressed]}
        >
          <Text style={styles.cancelButtonText}>{isBusy ? "Cancelling…" : "Cancel Booking"}</Text>
        </Pressable>
      )}

      {onDelete ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Delete ${seva.title}`}
          disabled={isDeleting}
          onPress={() => onDelete(seva)}
          style={({ pressed }) => [styles.deleteButton, pressed && styles.deleteButtonPressed]}
        >
          <Text style={styles.deleteButtonText}>{isDeleting ? "Deleting…" : "Delete seva"}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    ...shadows.card,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  headerText: {
    flex: 1,
  },
  title: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  subcategory: {
    ...typography.caption,
    color: colors.textBody,
    marginTop: 2,
  },
  statusTag: {
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  statusTagText: {
    ...typography.label,
    letterSpacing: 0.4,
  },
  time: {
    ...typography.caption,
    color: colors.primary,
  },
  slotsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  slots: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  badge: {
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    flexShrink: 1,
  },
  badgeText: {
    ...typography.label,
  },
  meter: {
    height: 6,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceMuted,
    overflow: "hidden",
  },
  meterFill: {
    height: "100%",
    borderRadius: radii.full,
  },
  primaryButton: {
    marginTop: spacing.xs,
    backgroundColor: colors.saffron[500],
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  primaryButtonPressed: {
    opacity: 0.85,
  },
  primaryButtonDisabled: {
    backgroundColor: colors.neutral[200],
  },
  primaryButtonText: {
    ...typography.label,
    color: colors.surface,
    letterSpacing: 0.6,
  },
  primaryButtonTextDisabled: {
    color: colors.neutral[600],
  },
  cancelButton: {
    marginTop: spacing.xs,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.semantic.danger,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  cancelButtonPressed: {
    backgroundColor: "rgba(181, 52, 31, 0.08)",
  },
  cancelButtonText: {
    ...typography.label,
    color: colors.semantic.danger,
    letterSpacing: 0.6,
  },
  deleteButton: {
    alignSelf: "flex-start",
    paddingVertical: spacing.xs,
  },
  deleteButtonPressed: {
    opacity: 0.6,
  },
  deleteButtonText: {
    ...typography.caption,
    color: colors.semantic.danger,
    textDecorationLine: "underline",
  },
});
