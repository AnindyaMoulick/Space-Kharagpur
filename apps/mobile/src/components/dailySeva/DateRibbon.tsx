import { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { buildDateRibbon } from "../../constants/dailySeva";
import { useDailySevaLayout } from "../../hooks/useDailySevaLayout";

type Props = {
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
};

/**
 * Horizontal day strip above the schedule. Days come from
 * buildDateRibbon(), which spans a couple of days back through two weeks
 * forward — yesterday stays reachable (a devotee checking what they missed)
 * without the strip pretending the schedule is open-ended.
 *
 * Sizing is responsive in width and *independent of anything below it*: the
 * ScrollView is flexShrink: 0 and the tiles carry their own computed width
 * and minimum height, so a screenful of seva cards can never squeeze this
 * strip. See useDailySevaLayout for how the numbers are derived.
 */
export function DateRibbon({ selectedDate, onSelectDate }: Props) {
  const layout = useDailySevaLayout();
  // Recomputed only when the component remounts, not on every keystroke
  // elsewhere on the screen — the day list only changes at midnight. (It's
  // deliberately independent of window size: resizing changes how wide the
  // tiles are, never which days exist.)
  const days = useMemo(() => buildDateRibbon(), []);

  const tileStyle = {
    width: layout.tileWidth,
    minHeight: layout.tileMinHeight,
    paddingVertical: layout.tilePaddingVertical,
  };

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[
        styles.strip,
        { paddingHorizontal: layout.horizontalPadding, gap: layout.gap },
      ]}
      style={styles.container}
    >
      {days.map((day) => {
        const isSelected = day.key === selectedDate;
        return (
          <Pressable
            key={day.key}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            accessibilityLabel={day.isToday ? `Today, ${day.weekday} ${day.dayOfMonth}` : `${day.weekday} ${day.dayOfMonth}`}
            onPress={() => onSelectDate(day.key)}
            style={({ pressed }) => [
              styles.day,
              tileStyle,
              isSelected && styles.daySelected,
              pressed && !isSelected && styles.dayPressed,
            ]}
          >
            <Text
              style={[styles.weekday, { fontSize: layout.weekdayFontSize }, isSelected && styles.textSelected]}
            >
              {day.weekday.toUpperCase()}
            </Text>
            <Text
              style={[
                styles.dayOfMonth,
                { fontSize: layout.dayFontSize, lineHeight: Math.round(layout.dayFontSize * 1.3) },
                isSelected && styles.textSelected,
              ]}
            >
              {day.dayOfMonth}
            </Text>
            {day.isToday ? (
              <View style={[styles.todayBadge, isSelected && styles.todayBadgeSelected]}>
                <Text
                  style={[
                    styles.todayBadgeText,
                    { fontSize: layout.badgeFontSize, lineHeight: Math.round(layout.badgeFontSize * 1.4) },
                    isSelected && styles.todayBadgeTextSelected,
                  ]}
                >
                  TODAY
                </Text>
              </View>
            ) : (
              // Keeps every tile the same height whether or not it carries a
              // badge, so the strip doesn't jog as it scrolls past today.
              <View style={{ height: Math.round(layout.badgeFontSize * 1.4) }} />
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    // flexGrow: 0 keeps the strip at its content height inside a column;
    // flexShrink: 0 is the half that matters here — without it the ScrollView
    // is a compressible flex child, and on web (where flex children may shrink
    // below their content) a long seva list squeezes it flatter and flatter.
    flexGrow: 0,
    flexShrink: 0,
    alignSelf: "stretch",
  },
  strip: {
    paddingVertical: spacing.md,
    // A row of tiles inside a horizontal scroller: they must keep the width
    // computed for them rather than being divided into the visible area.
    alignItems: "stretch",
  },
  day: {
    flexShrink: 0,
    flexGrow: 0,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  daySelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  dayPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  weekday: {
    ...typography.label,
    // fontSize/lineHeight come from the layout hook; lineHeight is dropped
    // here so it can't fight the responsive size.
    lineHeight: undefined,
    color: colors.textBody,
  },
  dayOfMonth: {
    ...typography.h3,
    lineHeight: undefined,
    color: colors.textPrimary,
  },
  textSelected: {
    color: colors.surface,
  },
  todayBadge: {
    borderRadius: radii.full,
    backgroundColor: colors.accentSoft,
    paddingHorizontal: spacing.xs,
  },
  todayBadgeSelected: {
    backgroundColor: colors.surface,
  },
  todayBadgeText: {
    ...typography.label,
    lineHeight: undefined,
    color: colors.accent,
  },
  todayBadgeTextSelected: {
    color: colors.primary,
  },
});
