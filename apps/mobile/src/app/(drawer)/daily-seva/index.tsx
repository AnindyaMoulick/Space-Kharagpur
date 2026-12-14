import { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMyDailySevaBookings } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { toDateKey } from "../../../constants/dailySeva";
import { CONTENT_MAX_WIDTH } from "../../../hooks/useDailySevaLayout";
import { ScheduleTab } from "../../../components/dailySeva/ScheduleTab";
import { MyBookingsTab } from "../../../components/dailySeva/MyBookingsTab";

type DailySevaTab = "schedule" | "bookings";

/**
 * Daily Seva = two halves behind a bottom bar: the day's schedule, and the
 * devotee's own reservations.
 *
 * Both stay mounted (hidden with display: none rather than unmounted), the
 * same pattern as the Classes screen — switching back to Schedule keeps the
 * selected day and scroll position instead of resetting to today.
 *
 * `selectedDate` lives here, not in ScheduleTab, so it survives a trip
 * through My Bookings.
 */
export default function DailySevaScreen() {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<DailySevaTab>("schedule");
  // A tapped "Today's Daily Seva" notification opens on that seva's day.
  const { date: linkedDate } = useLocalSearchParams<{ date?: string }>();
  const [selectedDate, setSelectedDate] = useState(() =>
    linkedDate && /^\d{4}-\d{2}-\d{2}$/.test(linkedDate) ? linkedDate : toDateKey(new Date()),
  );
  // A second notification tap while the screen is open changes the param.
  const [seenLinkedDate, setSeenLinkedDate] = useState(linkedDate);
  if (linkedDate !== seenLinkedDate) {
    setSeenLinkedDate(linkedDate);
    if (linkedDate && /^\d{4}-\d{2}-\d{2}$/.test(linkedDate)) {
      setSelectedDate(linkedDate);
      setActiveTab("schedule");
    }
  }
  // Only for the tab-bar count — the tab itself owns the real list.
  const { data: bookings } = useMyDailySevaBookings();
  const bookingCount = bookings?.length ?? 0;

  const tabs: Array<{ key: DailySevaTab; label: string; icon: string; badge?: number }> = [
    { key: "schedule", label: "SCHEDULE", icon: "🗓" },
    { key: "bookings", label: "MY BOOKINGS", icon: "🙏", badge: bookingCount },
  ];

  return (
    <View style={styles.container}>
      <View style={[styles.panel, activeTab !== "schedule" && styles.panelHidden]}>
        <ScheduleTab selectedDate={selectedDate} onSelectDate={setSelectedDate} />
      </View>
      <View style={[styles.panel, activeTab !== "bookings" && styles.panelHidden]}>
        <MyBookingsTab />
      </View>

      <View style={[styles.bottomNav, { paddingBottom: insets.bottom + spacing.sm }]}>
        <View style={styles.navInner}>
          {tabs.map((tab) => {
            const isActive = tab.key === activeTab;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                onPress={() => setActiveTab(tab.key)}
                style={({ pressed }) => [styles.navItem, pressed && styles.navItemPressed]}
              >
                <View>
                  <Text style={[styles.navIcon, !isActive && styles.navIconInactive]}>{tab.icon}</Text>
                  {tab.badge ? (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{tab.badge}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.navLabel, isActive && styles.navLabelActive]}>{tab.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    // minHeight: 0 on every link of the column, so the scrollable panel can
    // shrink to the space left over instead of expanding the chain.
    minHeight: 0,
    backgroundColor: colors.background,
  },
  panel: {
    flex: 1,
    minHeight: 0,
  },
  panelHidden: {
    display: "none",
  },
  bottomNav: {
    flexDirection: "row",
    // The nav owns its height for the same reason the date strip does — a
    // long list must not be able to squeeze it.
    flexShrink: 0,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.neutral[200],
    paddingTop: spacing.sm,
  },
  navInner: {
    flexDirection: "row",
    width: "100%",
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: "center",
  },
  navItem: {
    flex: 1,
    alignItems: "center",
    gap: 2,
    paddingVertical: spacing.xs,
  },
  navItemPressed: {
    opacity: 0.7,
  },
  navIcon: {
    fontSize: 18,
  },
  navIconInactive: {
    opacity: 0.5,
  },
  navLabel: {
    ...typography.label,
    color: colors.textMuted,
    letterSpacing: 0.6,
  },
  navLabelActive: {
    color: colors.primary,
  },
  badge: {
    position: "absolute",
    top: -4,
    right: -12,
    minWidth: 16,
    height: 16,
    borderRadius: radii.full,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  badgeText: {
    ...typography.label,
    fontSize: 10,
    lineHeight: 14,
    color: colors.surface,
  },
});
