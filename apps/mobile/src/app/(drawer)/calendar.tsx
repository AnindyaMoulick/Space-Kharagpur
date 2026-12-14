import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, SectionList, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Svg, { Path } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useVaishnavaYear } from "@space-kharagpur/api";
import { spacing, typography } from "@space-kharagpur/ui";
import { useTheme, useThemedStyles } from "../../theme/ThemeProvider";
import type { AppTheme } from "../../theme/themes";
import { PaisleyOrnament } from "../../components/home/PaisleyOrnament";
import { ChipRow, type Chip } from "../../components/vaishnavaCalendar/ChipRow";
import { EventDayCard } from "../../components/vaishnavaCalendar/EventDayCard";
import { bundledVaishnavaYear } from "../../data/vaishnava-calendar";
import {
  MONTH_NAMES,
  groupByDay,
  rollingYears,
  sectionsFor,
  todayInIST,
  type DayGroup,
  type MonthSection,
} from "../../utils/vaishnavaCalendar";
import { usePullToRefresh } from "../../hooks/usePullToRefresh";

/** "All" in the month row. */
const ALL = "all";
type MonthKey = typeof ALL | `${number}`;

const MONTH_CHIPS: Chip<MonthKey>[] = [
  { key: ALL, label: "All" },
  ...MONTH_NAMES.map((name, i) => ({ key: `${i}` as MonthKey, label: name })),
];

/**
 * Events: the Vaishnava calendar for Kharagpur.
 *
 * Five rolling years (this year in IST plus the next four), a month row with
 * "All", and one card per date. Data comes from the vaishnava_events table,
 * with the bundled copy shown first and kept as the offline fallback (see
 * useVaishnavaYear).
 */
export default function VaishnavaCalendarScreen() {
  const refreshControl = usePullToRefresh();
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  // Read once per visit: the screen opens on the current IST year and month.
  const [today] = useState(() => todayInIST());
  const years = useMemo(() => rollingYears(today.year), [today.year]);
  const yearChips = useMemo<Chip<number>[]>(() => years.map((y) => ({ key: y, label: String(y) })), [years]);

  const [year, setYear] = useState(today.year);
  const [monthKey, setMonthKey] = useState<MonthKey>(`${today.month}`);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());

  const { data, isFetching } = useVaishnavaYear(year, bundledVaishnavaYear);
  const events = data?.events;
  const days = useMemo(() => groupByDay(events ?? []), [events]);
  const month = monthKey === ALL ? null : Number(monthKey);
  const sections = useMemo(() => sectionsFor(days, month), [days, month]);

  const toggle = useCallback((date: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
  }, []);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));

  let empty: string;
  const hasYearData = (events?.length ?? 0) > 0;
  if (!hasYearData) empty = `Calendar for ${year} will be added soon.`;
  else empty = "No events this month.";
  // Nothing bundled and the first remote check still running: say so
  // rather than flash "will be added soon".
  const waitingForFirstLoad = !hasYearData && isFetching;

  return (
    <View style={styles.screen}>
      {/* Header. The safe-area padding sits outside the clipped row, so the
          paisley and title never draw under the status bar or clock. */}
      <View style={[styles.headerOuter, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <PaisleyOrnament corner="tr" size={96} opacity={0.12} color={theme.headerText} />
          <Pressable
            onPress={goBack}
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={8}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          >
            <BackGlyph color={theme.headerText} />
          </Pressable>
          <Text style={styles.title} accessibilityRole="header">
            Events
          </Text>
        </View>
      </View>

      <View style={styles.chips}>
        <ChipRow variant="year" chips={yearChips} selected={year} onSelect={setYear} />
        <ChipRow variant="month" chips={MONTH_CHIPS} selected={monthKey} onSelect={setMonthKey} />
      </View>

      {data?.source === "sample" ? (
        <Text style={styles.sampleBanner}>
          SAMPLE data (development build only) — not real dates. Import the Kharagpur GCal calendar before
          release.
        </Text>
      ) : null}

      <SectionList<DayGroup, MonthSection>
        refreshControl={refreshControl}
        sections={sections}
        keyExtractor={(item) => item.date}
        extraData={expanded}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + spacing.xxl }]}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) =>
          month == null ? <Text style={styles.monthHeading}>{section.title}</Text> : null
        }
        renderItem={({ item }) => (
          <EventDayCard day={item} expanded={expanded.has(item.date)} onToggle={toggle} />
        )}
        ListEmptyComponent={
          waitingForFirstLoad ? (
            <ActivityIndicator style={styles.spinner} color={theme.accent} />
          ) : (
            <Text style={styles.empty}>{empty}</Text>
          )
        }
      />
    </View>
  );
}

function BackGlyph({ color }: { color: string }) {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M15 18l-6-6 6-6" />
    </Svg>
  );
}

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: t.background,
    },
    headerOuter: {
      backgroundColor: t.header,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: 56,
      paddingHorizontal: spacing.sm,
      gap: spacing.xs,
      overflow: "hidden",
    },
    back: {
      width: 44,
      height: 44,
      alignItems: "center",
      justifyContent: "center",
    },
    pressed: {
      opacity: 0.6,
    },
    title: {
      ...typography.h3,
      color: t.headerText,
    },
    chips: {
      paddingVertical: spacing.sm,
      gap: spacing.xs,
      backgroundColor: t.background,
    },
    sampleBanner: {
      ...typography.caption,
      marginHorizontal: spacing.lg,
      marginBottom: spacing.sm,
      padding: spacing.sm,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: t.danger,
      color: t.danger,
      textAlign: "center",
    },
    list: {
      paddingTop: spacing.sm,
    },
    monthHeading: {
      ...typography.sectionHeader,
      color: t.text,
      paddingHorizontal: spacing.lg,
      marginTop: spacing.sm,
      marginBottom: spacing.sm,
    },
    empty: {
      ...typography.body,
      color: t.textSecondary,
      textAlign: "center",
      paddingHorizontal: spacing.xl,
      marginTop: spacing.xxl,
    },
    spinner: {
      marginTop: spacing.xxl,
    },
  });
