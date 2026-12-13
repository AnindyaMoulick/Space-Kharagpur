import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { VaishnavaEvent } from "@space-kharagpur/api";
import { radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { useTheme, useThemedStyles } from "../../theme/ThemeProvider";
import type { AppTheme } from "../../theme/themes";
import {
  CATEGORY_ICON,
  CATEGORY_LABEL,
  MONTH_NAMES,
  formatParana,
  moreEventsLabel,
  type DayGroup,
} from "../../utils/vaishnavaCalendar";

/**
 * One card per date: date box on the left, the day's most important event
 * on the right, and — when the day has more — a "N More Events" toggle that
 * expands the card in place to list all of them.
 */
export const EventDayCard = memo(function EventDayCard({
  day,
  expanded,
  onToggle,
}: {
  day: DayGroup;
  expanded: boolean;
  onToggle: (date: string) => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  const extra = day.events.length - 1;
  const shown = expanded ? day.events : day.events.slice(0, 1);
  const monthShort = (MONTH_NAMES[day.month] ?? "").slice(0, 3).toUpperCase();

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View
          style={styles.dateBox}
          accessible
          accessibilityLabel={`${day.day} ${MONTH_NAMES[day.month] ?? ""} ${day.year}`}
        >
          <Text style={styles.month}>{monthShort}</Text>
          <Text style={styles.day}>{day.day}</Text>
          <Text style={styles.year}>{day.year}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.events}>
          {shown.map((event, i) => (
            <EventLine key={event.id} event={event} first={i === 0} />
          ))}
        </View>
      </View>
      {extra > 0 ? (
        <Pressable
          onPress={() => onToggle(day.date)}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          hitSlop={8}
          style={({ pressed }) => [styles.more, pressed && styles.pressed]}
        >
          <Text style={styles.moreLabel}>{expanded ? "Show Less" : moreEventsLabel(extra)}</Text>
          <Chevron color={theme.accent} up={expanded} />
        </Pressable>
      ) : null}
    </View>
  );
});

function EventLine({ event, first }: { event: VaishnavaEvent; first: boolean }) {
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  const tag = theme.eventTags[event.category];
  const parana = formatParana(event);
  return (
    <View style={[styles.event, !first && styles.eventSeparated]}>
      <View style={styles.titleRow}>
        <View style={[styles.iconChip, { backgroundColor: tag.bg }]}>
          <Text style={styles.icon}>{CATEGORY_ICON[event.category]}</Text>
        </View>
        {/* No numberOfLines: long titles wrap and are never cut off. */}
        <Text style={styles.title}>{event.title}</Text>
      </View>
      {parana ? <Text style={styles.parana}>{parana}</Text> : null}
      <View style={[styles.tag, { backgroundColor: tag.bg }]}>
        <Text style={[styles.tagLabel, { color: tag.fg }]}>{CATEGORY_LABEL[event.category]}</Text>
      </View>
    </View>
  );
}

function Chevron({ color, up }: { color: string; up: boolean }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      <Path d={up ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} />
    </Svg>
  );
}

const DATE_BOX_WIDTH = 64;

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    card: {
      marginHorizontal: spacing.lg,
      marginBottom: spacing.md,
      borderRadius: radii.lg,
      backgroundColor: t.surface,
      padding: spacing.md,
      ...shadows.card,
    },
    row: {
      flexDirection: "row",
      alignItems: "stretch",
    },
    dateBox: {
      width: DATE_BOX_WIDTH,
      alignSelf: "flex-start",
      alignItems: "center",
      paddingVertical: spacing.sm,
      borderRadius: radii.md,
      backgroundColor: t.accentSoft,
    },
    month: {
      ...typography.label,
      color: t.text,
      letterSpacing: 0.8,
    },
    day: {
      fontFamily: typography.cardTitle.fontFamily,
      fontSize: 26,
      lineHeight: 32,
      color: t.accent,
    },
    year: {
      ...typography.label,
      fontSize: 11,
      lineHeight: 14,
      color: t.textSecondary,
    },
    divider: {
      width: StyleSheet.hairlineWidth * 2,
      backgroundColor: t.divider,
      marginHorizontal: spacing.md,
    },
    events: {
      flex: 1,
      minWidth: 0,
    },
    event: {
      gap: 6,
    },
    eventSeparated: {
      marginTop: spacing.md,
      paddingTop: spacing.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: t.divider,
    },
    titleRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: spacing.sm,
    },
    iconChip: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: "center",
      justifyContent: "center",
    },
    icon: {
      fontSize: 14,
      lineHeight: 18,
    },
    title: {
      ...typography.bodyMedium,
      fontFamily: typography.cardTitle.fontFamily,
      flex: 1,
      flexShrink: 1,
      color: t.text,
    },
    parana: {
      ...typography.caption,
      color: t.textSecondary,
      marginLeft: 34,
    },
    tag: {
      alignSelf: "flex-start",
      marginLeft: 34,
      paddingHorizontal: 10,
      paddingVertical: 2,
      borderRadius: radii.full,
    },
    tagLabel: {
      ...typography.label,
    },
    more: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-end",
      gap: 4,
      marginTop: spacing.sm,
      paddingVertical: 4,
    },
    moreLabel: {
      ...typography.label,
      fontSize: 13,
      color: t.accent,
    },
    pressed: {
      opacity: 0.7,
    },
  });
