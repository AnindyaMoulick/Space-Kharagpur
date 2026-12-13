import { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { istToday, programsThisWeek, usePrograms, useProfile, type Program } from "@space-kharagpur/api";
import { radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { useHomeStyles, type HomeColors } from "../../constants/homeTheme";
import { formatTimeLabel } from "../homeContent/formParts";
import { SectionHeader } from "./SectionHeader";

export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "6:30 PM – 8:00 PM" or "6:30 PM". */
export function programTime(program: Program): string {
  return program.end_time
    ? `${formatTimeLabel(program.start_time)} – ${formatTimeLabel(program.end_time)}`
    : formatTimeLabel(program.start_time);
}

/** "Every Sunday" or "Sat, 24 Oct". */
export function programRepeat(program: Program): string {
  if (program.weekday !== null) return `Every ${WEEKDAY_NAMES[program.weekday]}`;
  const [, m, d] = (program.program_date ?? "").split("-").map(Number) as [number, number, number];
  return `${d} ${MONTHS_SHORT[m - 1]}`;
}

/**
 * "Program Information" on home: the "+" for admins and what's on in the
 * next 7 days (weekly programs on their next day, plus one-date programs in
 * the window), nearest first. When nothing is on, admins see a prompt card
 * and devotees a plain "No upcoming programs" line.
 */
export function ProgramsSection() {
  const styles = useHomeStyles(makeStyles);
  const { isAdmin } = useProfile();
  const { data } = usePrograms();
  const today = istToday();
  const week = useMemo(() => programsThisWeek(data ?? [], today), [data, today]);

  return (
    <View style={styles.section}>
      <SectionHeader
        title="Program Information"
        href="/programs"
        onAdd={isAdmin ? () => router.push("/programs/edit") : undefined}
        addLabel="Add program"
      />
      {week.length > 0 ? (
        <View style={styles.card}>
          {week.map(({ program, date }, i) => (
            <Pressable
              key={`${program.id}-${date}`}
              onPress={() => router.push("/programs")}
              style={({ pressed }) => [styles.row, i > 0 && styles.rowDivider, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={`${program.title}, ${date === today ? "today" : WEEKDAY_NAMES[new Date(`${date}T00:00:00Z`).getUTCDay()]}, ${programTime(program)}${program.venue ? `, ${program.venue}` : ""}`}
            >
              <DayBadge date={date} isToday={date === today} />
              <View style={styles.rowText}>
                <Text style={styles.title} numberOfLines={2}>
                  {program.title}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {programTime(program)}
                  {program.venue ? ` · ${program.venue}` : ""}
                </Text>
                {program.weekday !== null ? <Text style={styles.repeat}>{programRepeat(program)}</Text> : null}
              </View>
            </Pressable>
          ))}
        </View>
      ) : isAdmin ? (
        <Pressable
          onPress={() => router.push("/programs/edit")}
          style={({ pressed }) => [styles.emptyCard, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.emptyText}>No programs this week – tap + to add</Text>
        </Pressable>
      ) : (
        <Text style={styles.emptyPlain}>No upcoming programs</Text>
      )}
    </View>
  );
}

/** "TODAY" or "SUN" over "15". */
function DayBadge({ date, isToday }: { date: string; isToday: boolean }) {
  const styles = useHomeStyles(makeStyles);
  const d = new Date(`${date}T00:00:00Z`);
  return (
    <View style={[styles.badge, isToday && styles.badgeToday]}>
      <Text style={[styles.badgeDay, isToday && styles.badgeTextToday]}>
        {isToday ? "TODAY" : WEEKDAY_NAMES[d.getUTCDay()]!.slice(0, 3).toUpperCase()}
      </Text>
      <Text style={[styles.badgeDate, isToday && styles.badgeTextToday]}>{d.getUTCDate()}</Text>
    </View>
  );
}

const makeStyles = (homeColors: HomeColors) =>
  StyleSheet.create({
    section: {
      // Same air above as the old plain heading under the darshan banner.
      marginTop: spacing.xl,
      marginBottom: spacing.xl,
    },
    card: {
      marginHorizontal: spacing.lg,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: homeColors.border,
      backgroundColor: homeColors.surface,
      ...shadows.card,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      minHeight: 64,
    },
    rowDivider: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: homeColors.border,
    },
    pressed: {
      opacity: 0.85,
    },
    badge: {
      width: 52,
      paddingVertical: spacing.xs + 2,
      borderRadius: radii.md,
      alignItems: "center",
      backgroundColor: homeColors.accentSoft,
    },
    badgeToday: {
      backgroundColor: homeColors.accent,
    },
    badgeDay: {
      ...typography.label,
      fontSize: 10,
      lineHeight: 13,
      color: homeColors.heading,
    },
    badgeDate: {
      ...typography.cardTitle,
      fontSize: 18,
      lineHeight: 22,
      color: homeColors.heading,
    },
    badgeTextToday: {
      color: homeColors.surface,
    },
    rowText: {
      flex: 1,
      gap: 2,
    },
    title: {
      ...typography.cardTitle,
      fontSize: 16,
      lineHeight: 21,
      color: homeColors.heading,
    },
    meta: {
      ...typography.caption,
      color: homeColors.body,
    },
    repeat: {
      ...typography.caption,
      fontSize: 12,
      color: homeColors.accent,
    },
    emptyCard: {
      marginHorizontal: spacing.lg,
      padding: spacing.lg,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: homeColors.border,
      backgroundColor: homeColors.surface,
    },
    emptyPlain: {
      ...typography.body,
      color: homeColors.body,
      paddingHorizontal: spacing.lg,
    },
    emptyText: {
      ...typography.body,
      color: homeColors.body,
      textAlign: "center",
    },
  });
