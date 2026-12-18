import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { Image } from "expo-image";
import { radii, spacing, typography } from "@space-kharagpur/ui";
import { useTheme, useThemedStyles } from "../../theme/ThemeProvider";
import type { AppTheme } from "../../theme/themes";
import { MONTH_NAMES } from "../../utils/vaishnavaCalendar";

/**
 * Themed form controls for the Announcement and Event editors. (The Forms &
 * Attendance controls in components/forms/ui.tsx use fixed colours; these
 * follow the devotee's chosen theme.)
 */

export function FormLabel({ children, required }: { children: ReactNode; required?: boolean }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Text style={styles.label}>
      {children}
      {required ? <Text style={styles.required}> *</Text> : null}
    </Text>
  );
}

export function FormHint({ children, tone }: { children: ReactNode; tone?: "error" }) {
  const styles = useThemedStyles(makeStyles);
  return <Text style={[styles.hint, tone === "error" && styles.error]}>{children}</Text>;
}

export function FormInput({ multiline, style, ...rest }: TextInputProps) {
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  return (
    <TextInput
      placeholderTextColor={theme.textSecondary}
      multiline={multiline}
      textAlignVertical={multiline ? "top" : "center"}
      style={[styles.input, multiline && styles.textArea, style]}
      {...rest}
    />
  );
}

/** "123 / 150", red once over the limit. */
export function CharCounter({ value, max }: { value: string; max: number }) {
  const styles = useThemedStyles(makeStyles);
  const over = value.length > max;
  return (
    <Text style={[styles.counter, over && styles.error]} accessibilityLiveRegion="polite">
      {value.length} / {max}
    </Text>
  );
}

export function FormButton({
  title,
  onPress,
  variant = "primary",
  loading,
  disabled,
}: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "outline" | "danger";
  loading?: boolean;
  disabled?: boolean;
}) {
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  const inactive = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        variant === "outline" && styles.buttonOutline,
        variant === "danger" && styles.buttonDanger,
        (pressed || inactive) && styles.dim,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === "primary" ? theme.buttonText : theme.accent} />
      ) : (
        <Text
          style={[
            styles.buttonText,
            variant === "outline" && styles.buttonTextOutline,
            variant === "danger" && styles.buttonTextDanger,
          ]}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Image
// ---------------------------------------------------------------------------

/**
 * Preview plus Gallery / Camera buttons; Change and Remove once an image is
 * chosen. `uri` is a local file (just picked) or the saved remote URL.
 */
export function ImageField({
  uri,
  onPick,
  onRemove,
  busy,
}: {
  uri: string | null;
  onPick: (source: "library" | "camera") => void;
  onRemove?: () => void;
  busy?: boolean;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.imageField}>
      {uri ? (
        <Image source={{ uri }} style={styles.preview} contentFit="contain" cachePolicy="memory-disk" />
      ) : (
        <View style={[styles.preview, styles.previewEmpty]}>
          <Text style={styles.hint}>No image chosen</Text>
        </View>
      )}
      <View style={styles.imageButtons}>
        <SmallButton label={uri ? "Change (gallery)" : "Gallery"} onPress={() => onPick("library")} disabled={busy} />
        <SmallButton label={uri ? "Change (camera)" : "Camera"} onPress={() => onPick("camera")} disabled={busy} />
        {uri && onRemove ? <SmallButton label="Remove" onPress={onRemove} disabled={busy} danger /> : null}
      </View>
    </View>
  );
}

function SmallButton({ label, onPress, disabled, danger }: { label: string; onPress: () => void; disabled?: boolean; danger?: boolean }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.smallButton, (pressed || disabled) && styles.dim]}
    >
      <Text style={[styles.smallButtonText, danger && styles.error]}>{label}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Date and time
// ---------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, "0");
const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

/** "Sat, 24 Oct 2026" from YYYY-MM-DD, without time-zone shifts. */
export function formatDateLabel(value: string): string {
  const [y, m, d] = value.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][date.getUTCDay()];
  return `${weekday}, ${d} ${(MONTH_NAMES[m - 1] ?? "").slice(0, 3)} ${y}`;
}

/** "6:30 PM" from "18:30". */
export function formatTimeLabel(value: string): string {
  const [h, m] = value.split(":").map(Number) as [number, number];
  return `${h % 12 === 0 ? 12 : h % 12}:${pad(m)} ${h >= 12 ? "PM" : "AM"}`;
}

/** Today as YYYY-MM-DD in the phone's own time zone. */
function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * The weeks of a month, Sunday first: each row exactly 7 cells (null =
 * outside the month). The first day's weekday comes from the real date.
 */
export function monthWeeks(year: number, month: number): (number | null)[][] {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (number | null)[] = [
    ...Array<null>(first).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/**
 * A tappable field that opens a month calendar: Sun–Sat in seven equal
 * columns, today ringed, the picked day filled, Cancel / OK to confirm.
 * Shows the date as "Tue, 15 Dec 2026"; stores YYYY-MM-DD.
 */
export function DateField({
  value,
  onChange,
  placeholder = "Choose a date",
  clearable,
  yearJump,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
  clearable?: boolean;
  /** Adds « » buttons that move a whole year — for birth dates. */
  yearJump?: boolean;
}) {
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(value);
  const today = todayIso();
  const startOf = (iso: string | null) => {
    const [y, m] = (iso ?? today).split("-").map(Number) as [number, number];
    return { year: y, month: m - 1 };
  };
  const [view, setView] = useState(() => startOf(value));

  const openPicker = () => {
    setPending(value);
    setView(startOf(value));
    setOpen(true);
  };
  const confirm = () => {
    if (pending) onChange(pending);
    setOpen(false);
  };
  const shift = (delta: number) => {
    const m = view.month + delta;
    setView({ year: view.year + Math.floor(m / 12), month: ((m % 12) + 12) % 12 });
  };
  const weeks = monthWeeks(view.year, view.month);

  return (
    <>
      <View style={styles.fieldRow}>
        <Pressable onPress={openPicker} style={[styles.input, styles.fieldButton]} accessibilityRole="button">
          <Text style={value ? styles.fieldValue : styles.fieldPlaceholder}>{value ? formatDateLabel(value) : placeholder}</Text>
        </Pressable>
        {clearable && value ? (
          <Pressable onPress={() => onChange(null)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear date">
            <Text style={styles.clear}>Clear</Text>
          </Pressable>
        ) : null}
      </View>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <Text style={styles.pickedLabel}>{pending ? formatDateLabel(pending) : "Pick a date"}</Text>
            <View style={styles.monthRow}>
              {yearJump ? (
                <Pressable onPress={() => shift(-12)} hitSlop={12} accessibilityLabel="Previous year">
                  <Text style={styles.monthArrow}>«</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={() => shift(-1)} hitSlop={12} accessibilityLabel="Previous month">
                <Text style={styles.monthArrow}>‹</Text>
              </Pressable>
              <Text style={styles.monthTitle}>
                {MONTH_NAMES[view.month]} {view.year}
              </Text>
              <Pressable onPress={() => shift(1)} hitSlop={12} accessibilityLabel="Next month">
                <Text style={styles.monthArrow}>›</Text>
              </Pressable>
              {yearJump ? (
                <Pressable onPress={() => shift(12)} hitSlop={12} accessibilityLabel="Next year">
                  <Text style={styles.monthArrow}>»</Text>
                </Pressable>
              ) : null}
            </View>
            <View>
              <View style={styles.week}>
                {WEEKDAYS.map((d, i) => (
                  <Text key={`w${i}`} style={styles.weekday}>
                    {d}
                  </Text>
                ))}
              </View>
              {weeks.map((week, w) => (
                <View key={`r${w}`} style={styles.week}>
                  {week.map((day, i) => {
                    if (day == null) return <View key={`e${w}-${i}`} style={styles.cell} />;
                    const iso = `${view.year}-${pad(view.month + 1)}-${pad(day)}`;
                    const selected = iso === pending;
                    const isToday = iso === today;
                    return (
                      <Pressable
                        key={iso}
                        style={styles.cell}
                        onPress={() => setPending(iso)}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        accessibilityLabel={`${formatDateLabel(iso)}${isToday ? ", today" : ""}`}
                      >
                        <View
                          style={[
                            styles.dayDot,
                            isToday && !selected && { borderWidth: 1.5, borderColor: theme.accent },
                            selected && { backgroundColor: theme.accent },
                          ]}
                        >
                          <Text
                            style={[
                              styles.cellText,
                              isToday && !selected && { color: theme.accent },
                              selected && { color: theme.buttonText },
                            ]}
                          >
                            {day}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
            <View style={styles.dialogActions}>
              <Pressable onPress={() => setView(startOf(today))} hitSlop={8} accessibilityRole="button">
                <Text style={styles.dialogLink}>Today</Text>
              </Pressable>
              <View style={{ flex: 1 }} />
              <Pressable onPress={() => setOpen(false)} hitSlop={8} accessibilityRole="button">
                <Text style={styles.dialogLink}>Cancel</Text>
              </Pressable>
              <Pressable onPress={confirm} disabled={!pending} hitSlop={8} accessibilityRole="button">
                <Text style={[styles.dialogLink, styles.dialogOk, !pending && { opacity: 0.4 }]}>OK</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 12 }, (_, i) => pad(i * 5));

/** Optional time: hour / minute (5-minute steps) / AM-PM, stored as "HH:MM". */
export function TimeField({
  value,
  onChange,
  placeholder = "Add a time (optional)",
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
}) {
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  // What the field held when the picker opened, so Cancel can put it back.
  const [before, setBefore] = useState<string | null>(value);
  const [h24, m] = (value ?? "18:00").split(":").map(Number) as [number, number];
  const hour = h24 % 12 === 0 ? 12 : h24 % 12;
  const pm = h24 >= 12;
  const minute = pad(Math.round(m / 5) * 5 === 60 ? 55 : Math.round(m / 5) * 5);
  const set = (next: { hour?: number; minute?: string; pm?: boolean }) => {
    const hh = (next.hour ?? hour) % 12 + ((next.pm ?? pm) ? 12 : 0);
    onChange(`${pad(hh)}:${next.minute ?? minute}`);
  };

  const column = <T,>(items: readonly T[], selected: T, label: (v: T) => string, onPick: (v: T) => void) => (
    <ScrollView style={styles.timeColumn} contentContainerStyle={{ paddingVertical: spacing.xs }}>
      {items.map((item) => {
        const active = item === selected;
        return (
          <Pressable
            key={label(item)}
            onPress={() => onPick(item)}
            style={[styles.timeCell, active && { backgroundColor: theme.accent }]}
            accessibilityRole="button"
          >
            <Text style={[styles.cellText, active && { color: theme.buttonText }]}>{label(item)}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );

  return (
    <>
      <View style={styles.fieldRow}>
        <Pressable
          onPress={() => {
            setBefore(value);
            if (!value) onChange("18:00");
            setOpen(true);
          }}
          style={[styles.input, styles.fieldButton]}
          accessibilityRole="button"
        >
          <Text style={value ? styles.fieldValue : styles.fieldPlaceholder}>{value ? formatTimeLabel(value) : placeholder}</Text>
        </Pressable>
        {value ? (
          <Pressable onPress={() => onChange(null)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Remove time">
            <Text style={styles.clear}>Clear</Text>
          </Pressable>
        ) : null}
      </View>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <Text style={styles.monthTitle}>{value ? formatTimeLabel(value) : ""}</Text>
            <View style={styles.timeColumns}>
              {column(HOURS, hour, String, (v) => set({ hour: v }))}
              {column(MINUTES, minute, String, (v) => set({ minute: v }))}
              {column([false, true] as const, pm, (v) => (v ? "PM" : "AM"), (v) => set({ pm: v }))}
            </View>
            <View style={styles.dialogActions}>
              <View style={{ flex: 1 }} />
              <Pressable
                onPress={() => {
                  onChange(before);
                  setOpen(false);
                }}
                hitSlop={8}
                accessibilityRole="button"
              >
                <Text style={styles.dialogLink}>Cancel</Text>
              </Pressable>
              <Pressable onPress={() => setOpen(false)} hitSlop={8} accessibilityRole="button">
                <Text style={[styles.dialogLink, styles.dialogOk]}>OK</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    label: {
      ...typography.label,
      fontSize: 13,
      color: t.text,
      marginTop: spacing.lg,
      marginBottom: spacing.xs,
    },
    required: {
      color: t.danger,
    },
    hint: {
      ...typography.caption,
      color: t.textSecondary,
    },
    error: {
      color: t.danger,
    },
    input: {
      ...typography.body,
      color: t.text,
      backgroundColor: t.surface,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: t.divider,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 2,
      minHeight: 48,
    },
    textArea: {
      minHeight: 120,
    },
    counter: {
      ...typography.caption,
      color: t.textSecondary,
      alignSelf: "flex-end",
      marginTop: 4,
    },
    button: {
      minHeight: 48,
      borderRadius: radii.md,
      backgroundColor: t.button,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: spacing.lg,
      flex: 1,
    },
    buttonOutline: {
      backgroundColor: "transparent",
      borderWidth: 1,
      borderColor: t.accent,
    },
    buttonDanger: {
      backgroundColor: "transparent",
      borderWidth: 1,
      borderColor: t.danger,
    },
    buttonText: {
      ...typography.bodyMedium,
      color: t.buttonText,
    },
    buttonTextOutline: {
      color: t.accent,
    },
    buttonTextDanger: {
      color: t.danger,
    },
    dim: {
      opacity: 0.6,
    },
    imageField: {
      gap: spacing.sm,
    },
    preview: {
      width: "100%",
      aspectRatio: 4 / 3,
      borderRadius: radii.lg,
      backgroundColor: t.surfaceMuted,
    },
    previewEmpty: {
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: t.divider,
    },
    imageButtons: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
    },
    smallButton: {
      paddingHorizontal: spacing.md,
      minHeight: 40,
      justifyContent: "center",
      borderRadius: radii.full,
      borderWidth: 1,
      borderColor: t.divider,
      backgroundColor: t.surface,
    },
    smallButtonText: {
      ...typography.label,
      fontSize: 13,
      color: t.accent,
    },
    fieldRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
    },
    fieldButton: {
      flex: 1,
      justifyContent: "center",
    },
    fieldValue: {
      ...typography.body,
      color: t.text,
    },
    fieldPlaceholder: {
      ...typography.body,
      color: t.textSecondary,
    },
    clear: {
      ...typography.label,
      fontSize: 13,
      color: t.accent,
    },
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.45)",
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.lg,
    },
    sheet: {
      width: "100%",
      maxWidth: 380,
      backgroundColor: t.surface,
      borderRadius: radii.lg,
      padding: spacing.lg,
      gap: spacing.md,
    },
    monthRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    monthArrow: {
      ...typography.h3,
      color: t.accent,
      paddingHorizontal: spacing.md,
    },
    monthTitle: {
      ...typography.cardTitle,
      color: t.text,
      textAlign: "center",
      flex: 1,
    },
    // One row per week, seven flex: 1 cells: always exactly seven equal
    // columns. (Percentage widths in a wrapping row rounded up on Android,
    // pushed Saturday onto the next line and shifted every date by a day.)
    week: {
      flexDirection: "row",
    },
    weekday: {
      ...typography.label,
      flex: 1,
      textAlign: "center",
      color: t.textSecondary,
      paddingVertical: spacing.xs,
    },
    cell: {
      flex: 1,
      height: 42,
      alignItems: "center",
      justifyContent: "center",
    },
    dayDot: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: "center",
      justifyContent: "center",
    },
    pickedLabel: {
      ...typography.caption,
      color: t.textSecondary,
      textAlign: "center",
    },
    dialogActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.lg,
    },
    dialogLink: {
      ...typography.bodyMedium,
      color: t.accent,
      paddingVertical: spacing.xs,
    },
    dialogOk: {
      fontWeight: "700",
    },
    cellText: {
      ...typography.bodyMedium,
      color: t.text,
    },
    timeColumns: {
      flexDirection: "row",
      gap: spacing.sm,
      height: 220,
    },
    timeColumn: {
      flex: 1,
    },
    timeCell: {
      minHeight: 40,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radii.md,
    },
  });

/**
 * A date and a time together, for deadlines and event start/end. Value and
 * onChange use "YYYY-MM-DD HH:mm" in local time ("" = none), the format
 * utils/dateTime's toLocalInput/fromLocalInput read and write. Picking a
 * date with no time yet uses `defaultTime`.
 */
export function DateTimeField({
  value,
  onChange,
  clearable,
  datePlaceholder,
  defaultTime = "18:00",
}: {
  value: string;
  onChange: (value: string) => void;
  clearable?: boolean;
  datePlaceholder?: string;
  defaultTime?: string;
}) {
  const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(value.trim());
  const date = match?.[1] ?? null;
  const time = match?.[2] ?? null;
  return (
    <View style={{ gap: spacing.sm }}>
      <DateField
        value={date}
        placeholder={datePlaceholder}
        clearable={clearable}
        onChange={(d) => onChange(d ? `${d} ${time ?? defaultTime}` : "")}
      />
      {date ? (
        <TimeField value={time} placeholder="Add a time" onChange={(t) => onChange(`${date} ${t ?? defaultTime}`)} />
      ) : null}
    </View>
  );
}
