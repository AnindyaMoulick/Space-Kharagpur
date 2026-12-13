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

/** A tappable field that opens a month-grid calendar. */
export function DateField({
  value,
  onChange,
  placeholder = "Choose a date",
  clearable,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
  clearable?: boolean;
}) {
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const initial = value ? value.split("-").map(Number) : null;
  const now = new Date();
  const [view, setView] = useState({ year: initial?.[0] ?? now.getFullYear(), month: (initial?.[1] ?? now.getMonth() + 1) - 1 });

  const first = new Date(Date.UTC(view.year, view.month, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(view.year, view.month + 1, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array<null>(first).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const shift = (delta: number) => {
    const m = view.month + delta;
    setView({ year: view.year + Math.floor(m / 12), month: ((m % 12) + 12) % 12 });
  };

  return (
    <>
      <View style={styles.fieldRow}>
        <Pressable onPress={() => setOpen(true)} style={[styles.input, styles.fieldButton]} accessibilityRole="button">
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
            <View style={styles.monthRow}>
              <Pressable onPress={() => shift(-1)} hitSlop={12} accessibilityLabel="Previous month">
                <Text style={styles.monthArrow}>‹</Text>
              </Pressable>
              <Text style={styles.monthTitle}>
                {MONTH_NAMES[view.month]} {view.year}
              </Text>
              <Pressable onPress={() => shift(1)} hitSlop={12} accessibilityLabel="Next month">
                <Text style={styles.monthArrow}>›</Text>
              </Pressable>
            </View>
            <View style={styles.grid}>
              {WEEKDAYS.map((d, i) => (
                <Text key={`w${i}`} style={styles.weekday}>
                  {d}
                </Text>
              ))}
              {cells.map((day, i) => {
                if (day == null) return <View key={`e${i}`} style={styles.cell} />;
                const iso = `${view.year}-${pad(view.month + 1)}-${pad(day)}`;
                const selected = iso === value;
                return (
                  <Pressable
                    key={iso}
                    style={[styles.cell, selected && { backgroundColor: theme.accent }]}
                    onPress={() => {
                      onChange(iso);
                      setOpen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={formatDateLabel(iso)}
                  >
                    <Text style={[styles.cellText, selected && { color: theme.buttonText }]}>{day}</Text>
                  </Pressable>
                );
              })}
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
export function TimeField({ value, onChange }: { value: string | null; onChange: (value: string | null) => void }) {
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  const [open, setOpen] = useState(false);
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
            if (!value) onChange("18:00");
            setOpen(true);
          }}
          style={[styles.input, styles.fieldButton]}
          accessibilityRole="button"
        >
          <Text style={value ? styles.fieldValue : styles.fieldPlaceholder}>{value ? formatTimeLabel(value) : "Add a time (optional)"}</Text>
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
            <FormButton title="Done" onPress={() => setOpen(false)} />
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
    },
    grid: {
      flexDirection: "row",
      flexWrap: "wrap",
    },
    weekday: {
      ...typography.label,
      width: `${100 / 7}%`,
      textAlign: "center",
      color: t.textSecondary,
      paddingVertical: spacing.xs,
    },
    cell: {
      width: `${100 / 7}%`,
      aspectRatio: 1,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radii.full,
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
