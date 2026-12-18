import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { istToday } from "@space-kharagpur/api";
import { colors, fontFamily, radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { monthWeeks } from "../homeContent/formParts";
import { MONTH_NAMES } from "../../utils/vaishnavaCalendar";
import { formatDarshanDate, formatDarshanSlashDate } from "../../utils/driveDarshan";
import { CalendarIcon, ChevronDownIcon } from "./DarshanIcons";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Labeled "Select Date" dropdown displaying DD/MM/YYYY with a downward
 * chevron. Tapping opens a calendar picker modal that highlights dates
 * with uploaded darshans and lets users pick today or any previous date.
 */
export function DarshanDatePicker({
  value,
  onChange,
  availableDates = [],
}: {
  /** YYYY-MM-DD */
  value: string;
  onChange: (date: string) => void;
  /** YYYY-MM-DD dates that have darshan photos uploaded, newest first. */
  availableDates?: readonly string[];
}) {
  const today = istToday();
  const [open, setOpen] = useState(false);

  const startOf = (iso: string) => {
    const [y, m] = iso.split("-").map(Number) as [number, number];
    return { year: y || Number(today.slice(0, 4)), month: (m || 1) - 1 };
  };
  const [view, setView] = useState(() => startOf(value));

  const availableSet = useMemo(() => new Set(availableDates), [availableDates]);
  const recentDates = useMemo(() => availableDates.slice(0, 10), [availableDates]);
  const weeks = useMemo(() => monthWeeks(view.year, view.month), [view.year, view.month]);

  const openModal = () => {
    setView(startOf(value));
    setOpen(true);
  };

  const pickDate = (iso: string) => {
    onChange(iso);
    setOpen(false);
  };

  const shift = (delta: number) => {
    const nextMonth = view.month + delta;
    setView({
      year: view.year + Math.floor(nextMonth / 12),
      month: ((nextMonth % 12) + 12) % 12,
    });
  };

  const todayYear = Number(today.slice(0, 4));
  const todayMonth = Number(today.slice(5, 7)) - 1;
  const canGoNextMonth = view.year < todayYear || (view.year === todayYear && view.month < todayMonth);

  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>Select Date</Text>
      <Pressable
        onPress={openModal}
        accessibilityRole="button"
        accessibilityLabel={`Select Date, currently ${formatDarshanSlashDate(value)}`}
        style={({ pressed }) => [styles.dropdown, pressed && styles.dropdownPressed]}
      >
        <View style={styles.dropdownLeft}>
          <CalendarIcon color={colors.accent} size={18} />
          <Text style={styles.dropdownValue}>{formatDarshanSlashDate(value)}</Text>
        </View>
        <ChevronDownIcon color={colors.primaryDark} size={18} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select Darshan Date</Text>
              <Pressable onPress={() => setOpen(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
                <Text style={styles.closeGlyph}>✕</Text>
              </Pressable>
            </View>

            {recentDates.length > 0 ? (
              <View style={styles.recentBlock}>
                <Text style={styles.recentLabel}>Recent Uploads</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.recentChips}
                >
                  {recentDates.map((iso) => {
                    const active = iso === value;
                    return (
                      <Pressable
                        key={iso}
                        onPress={() => pickDate(iso)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={[styles.recentChip, active && styles.recentChipActive]}
                      >
                        <Text style={[styles.recentChipText, active && styles.recentChipTextActive]}>
                          {formatDarshanDate(iso)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            <View style={styles.monthRow}>
              <Pressable onPress={() => shift(-1)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Previous month">
                <Text style={styles.monthArrow}>‹</Text>
              </Pressable>
              <Text style={styles.monthTitle}>
                {MONTH_NAMES[view.month]} {view.year}
              </Text>
              <Pressable
                onPress={() => canGoNextMonth && shift(1)}
                disabled={!canGoNextMonth}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Next month"
              >
                <Text style={[styles.monthArrow, !canGoNextMonth && styles.arrowDisabled]}>›</Text>
              </Pressable>
            </View>

            <View>
              <View style={styles.week}>
                {WEEKDAYS.map((w, i) => (
                  <Text key={`w-${i}`} style={styles.weekday}>
                    {w}
                  </Text>
                ))}
              </View>
              {weeks.map((week, wIdx) => (
                <View key={`row-${wIdx}`} style={styles.week}>
                  {week.map((day, dIdx) => {
                    if (day == null) return <View key={`e-${wIdx}-${dIdx}`} style={styles.cell} />;
                    const iso = `${view.year}-${pad(view.month + 1)}-${pad(day)}`;
                    const isFuture = iso > today;
                    const isSelected = iso === value;
                    const isToday = iso === today;
                    const hasPhotos = availableSet.has(iso);
                    return (
                      <Pressable
                        key={iso}
                        disabled={isFuture}
                        onPress={() => pickDate(iso)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected, disabled: isFuture }}
                        accessibilityLabel={`${formatDarshanDate(iso)}${hasPhotos ? ", has darshan photos" : ""}`}
                        style={styles.cell}
                      >
                        <View
                          style={[
                            styles.dayDot,
                            isToday && !isSelected && styles.dayToday,
                            isSelected && styles.daySelected,
                          ]}
                        >
                          <Text
                            style={[
                              styles.dayText,
                              isFuture && styles.dayFutureText,
                              isToday && !isSelected && styles.dayTodayText,
                              isSelected && styles.daySelectedText,
                            ]}
                          >
                            {day}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.uploadIndicator,
                            !hasPhotos && styles.uploadIndicatorHidden,
                            isSelected && styles.uploadIndicatorSelected,
                          ]}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>

            <View style={styles.footer}>
              <View style={styles.legend}>
                <View style={styles.uploadIndicator} />
                <Text style={styles.legendText}>Darshan available</Text>
              </View>
              <Pressable onPress={() => pickDate(today)} hitSlop={8} accessibilityRole="button">
                <Text style={styles.todayLink}>Today</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  fieldGroup: {
    gap: spacing.xs + 2,
  },
  fieldLabel: {
    fontFamily: fontFamily.semiBold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.primaryDark,
    marginLeft: 2,
  },
  dropdown: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    borderRadius: radii.md + 2,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    paddingHorizontal: spacing.md + 2,
    minHeight: 50,
    ...shadows.card,
  },
  dropdownPressed: {
    opacity: 0.88,
  },
  dropdownLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm + 2,
  },
  dropdownValue: {
    fontFamily: fontFamily.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.textPrimary,
    letterSpacing: 0.3,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(26, 18, 12, 0.48)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
  sheet: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: spacing.lg,
    gap: spacing.md,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sheetTitle: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  closeGlyph: {
    fontSize: 18,
    color: colors.textBody,
    paddingHorizontal: 4,
  },
  recentBlock: {
    gap: spacing.xs + 2,
  },
  recentLabel: {
    ...typography.label,
    color: colors.textBody,
  },
  recentChips: {
    gap: spacing.xs + 2,
    paddingVertical: 2,
  },
  recentChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  recentChipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  recentChipText: {
    ...typography.label,
    color: colors.primaryDark,
  },
  recentChipTextActive: {
    color: "#FFFFFF",
  },
  monthRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  monthArrow: {
    ...typography.h2,
    color: colors.accent,
    paddingHorizontal: spacing.md,
  },
  arrowDisabled: {
    opacity: 0.25,
  },
  monthTitle: {
    ...typography.cardTitle,
    fontSize: 16,
    color: colors.textPrimary,
    textAlign: "center",
    flex: 1,
  },
  week: {
    flexDirection: "row",
  },
  weekday: {
    ...typography.label,
    flex: 1,
    textAlign: "center",
    color: colors.textBody,
    paddingVertical: spacing.xs,
  },
  cell: {
    flex: 1,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  dayDot: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  dayToday: {
    borderWidth: 1.5,
    borderColor: colors.accent,
  },
  daySelected: {
    backgroundColor: colors.accent,
  },
  dayText: {
    fontFamily: fontFamily.medium,
    fontSize: 14,
    color: colors.textPrimary,
  },
  dayFutureText: {
    color: colors.neutral[300],
  },
  dayTodayText: {
    color: colors.accent,
    fontFamily: fontFamily.bold,
  },
  daySelectedText: {
    color: "#FFFFFF",
    fontFamily: fontFamily.bold,
  },
  uploadIndicator: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.accent,
  },
  uploadIndicatorHidden: {
    opacity: 0,
  },
  uploadIndicatorSelected: {
    backgroundColor: colors.primaryDark,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.neutral[100],
  },
  legend: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendText: {
    ...typography.caption,
    color: colors.textBody,
  },
  todayLink: {
    fontFamily: fontFamily.semiBold,
    fontSize: 14,
    color: colors.accent,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
});
