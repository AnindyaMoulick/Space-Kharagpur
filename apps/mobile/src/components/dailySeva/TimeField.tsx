import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { formatTime } from "../../constants/dailySeva";

type Props = {
  label: string;
  /** 24-hour "HH:MM" — the shape postgres `time` accepts directly. */
  value: string;
  onChange: (value: string) => void;
};

const HOURS = Array.from({ length: 12 }, (_, index) => index + 1);
// Quarter-hours only. Temple shifts start on the clock or the half hour, and
// a 60-row minute column is a worse experience than a 4-row one.
const MINUTES = ["00", "15", "30", "45"];
const MERIDIEMS = ["AM", "PM"] as const;

type Meridiem = (typeof MERIDIEMS)[number];

function parse(value: string): { hour: number; minute: string; meridiem: Meridiem } {
  const [rawHours, rawMinutes] = value.split(":");
  const hours24 = Number.parseInt(rawHours ?? "0", 10);
  return {
    hour: hours24 % 12 === 0 ? 12 : hours24 % 12,
    minute: rawMinutes ?? "00",
    meridiem: hours24 >= 12 ? "PM" : "AM",
  };
}

function toValue(hour: number, minute: string, meridiem: Meridiem): string {
  const base = hour % 12;
  const hours24 = meridiem === "PM" ? base + 12 : base;
  return `${String(hours24).padStart(2, "0")}:${minute}`;
}

/**
 * Three-column time picker with no extra dependency.
 * @react-native-community/datetimepicker would mean a native module (and
 * nothing at all on web); this is the same 12-hour hour/minute/AM-PM choice
 * the admin form actually needs, rendered identically everywhere.
 */
export function TimeField({ label, value, onChange }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const current = parse(value);

  const update = (next: Partial<{ hour: number; minute: string; meridiem: Meridiem }>) => {
    onChange(
      toValue(
        next.hour ?? current.hour,
        next.minute ?? current.minute,
        next.meridiem ?? current.meridiem,
      ),
    );
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${formatTime(value)}`}
        onPress={() => setIsOpen(true)}
        style={({ pressed }) => [styles.field, pressed && styles.fieldPressed]}
      >
        <Text style={styles.fieldText}>{formatTime(value)}</Text>
        <Text style={styles.clock}>🕑</Text>
      </Pressable>

      <Modal visible={isOpen} transparent animationType="fade" onRequestClose={() => setIsOpen(false)}>
        <Pressable style={styles.scrim} onPress={() => setIsOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sheetTitle}>{label}</Text>
            <View style={styles.columns}>
              <ScrollView style={styles.column} contentContainerStyle={styles.columnContent}>
                {HOURS.map((hour) => (
                  <Pressable
                    key={hour}
                    onPress={() => update({ hour })}
                    style={[styles.cell, hour === current.hour && styles.cellSelected]}
                  >
                    <Text style={[styles.cellText, hour === current.hour && styles.cellTextSelected]}>
                      {hour}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              <ScrollView style={styles.column} contentContainerStyle={styles.columnContent}>
                {MINUTES.map((minute) => (
                  <Pressable
                    key={minute}
                    onPress={() => update({ minute })}
                    style={[styles.cell, minute === current.minute && styles.cellSelected]}
                  >
                    <Text style={[styles.cellText, minute === current.minute && styles.cellTextSelected]}>
                      {minute}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              <View style={styles.column}>
                {MERIDIEMS.map((meridiem) => (
                  <Pressable
                    key={meridiem}
                    onPress={() => update({ meridiem })}
                    style={[styles.cell, meridiem === current.meridiem && styles.cellSelected]}
                  >
                    <Text
                      style={[styles.cellText, meridiem === current.meridiem && styles.cellTextSelected]}
                    >
                      {meridiem}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <Pressable style={styles.doneButton} onPress={() => setIsOpen(false)}>
              <Text style={styles.doneButtonText}>Done</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  label: {
    ...typography.label,
    color: colors.primary,
    marginBottom: spacing.xs,
  },
  field: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  fieldPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  fieldText: {
    ...typography.body,
    color: colors.textPrimary,
  },
  clock: {
    fontSize: 14,
  },
  scrim: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.35)",
    justifyContent: "center",
    padding: spacing.xl,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
  },
  sheetTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  columns: {
    flexDirection: "row",
    gap: spacing.sm,
    height: 200,
  },
  column: {
    flex: 1,
  },
  columnContent: {
    gap: spacing.xs,
  },
  cell: {
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
    alignItems: "center",
  },
  cellSelected: {
    backgroundColor: colors.surfaceMuted,
  },
  cellText: {
    ...typography.body,
    color: colors.textBody,
  },
  cellTextSelected: {
    ...typography.bodyMedium,
    color: colors.primary,
  },
  doneButton: {
    marginTop: spacing.md,
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: spacing.sm,
    alignItems: "center",
  },
  doneButtonText: {
    ...typography.bodyMedium,
    color: colors.surface,
  },
});
