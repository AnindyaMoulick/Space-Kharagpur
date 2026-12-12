import type { ReactNode } from "react";
import { Pressable, StyleSheet, Switch, Text, TextInput, View, type TextInputProps } from "react-native";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";

// Small building blocks shared by the Forms & Attendance admin screens, so
// every screen there looks and behaves the same.

export function Label({ children }: { children: ReactNode }) {
  return <Text style={styles.label}>{children}</Text>;
}

export function Hint({ children }: { children: ReactNode }) {
  return <Text style={styles.hint}>{children}</Text>;
}

export function Input({ multiline, style, ...rest }: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={colors.neutral[400]}
      multiline={multiline}
      style={[multiline ? styles.textArea : styles.input, style]}
      {...rest}
    />
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((option) => (
        <Pressable
          key={option.value}
          style={[styles.segment, value === option.value && styles.segmentActive]}
          onPress={() => onChange(option.value)}
          accessibilityRole="button"
          accessibilityState={{ selected: value === option.value }}
        >
          <Text style={[styles.segmentText, value === option.value && styles.segmentTextActive]}>{option.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function SwitchRow({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.switchRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.switchLabel}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.saffron[300], false: colors.neutral[200] }}
        thumbColor={value ? colors.saffron[500] : colors.neutral[0]}
      />
    </View>
  );
}

export function Button({
  title,
  onPress,
  disabled,
  variant = "primary",
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: "primary" | "outline" | "danger";
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        variant === "outline" && styles.buttonOutline,
        variant === "danger" && styles.buttonDanger,
        (pressed || disabled) && styles.buttonDim,
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          variant === "outline" && styles.buttonTextOutline,
          variant === "danger" && styles.buttonTextDanger,
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

export function Centered({ children }: { children: ReactNode }) {
  return (
    <View style={styles.centered}>
      <Text style={[typography.body, { textAlign: "center", color: colors.neutral[600] }]}>{children}</Text>
    </View>
  );
}

/** Coloured pill for an event/form status. */
export function StatusPill({ label, tone }: { label: string; tone: "good" | "muted" | "warn" | "bad" }) {
  const palette = {
    good: { bg: "#DFF5E3", fg: "#1E6B34" },
    muted: { bg: colors.neutral[100], fg: colors.neutral[600] },
    warn: { bg: "#FFF1D6", fg: "#8A5A00" },
    bad: { bg: "#FBE0DC", fg: "#9B2C1E" },
  }[tone];
  return (
    <View style={[styles.pill, { backgroundColor: palette.bg }]}>
      <Text style={[styles.pillText, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

export const formStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.huge },
});

const styles = StyleSheet.create({
  label: {
    ...typography.label,
    color: colors.neutral[600],
    marginTop: spacing.lg,
    marginBottom: spacing.xs,
  },
  hint: { ...typography.caption, color: colors.neutral[500], marginTop: 2 },
  input: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  textArea: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.md,
    minHeight: 90,
    textAlignVertical: "top",
  },
  segmented: {
    flexDirection: "row",
    flexWrap: "wrap",
    backgroundColor: colors.neutral[100],
    borderRadius: radii.md,
    padding: 2,
  },
  segment: {
    flexGrow: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    alignItems: "center",
    borderRadius: radii.sm,
  },
  segmentActive: { backgroundColor: colors.neutral[0] },
  segmentText: { ...typography.label, color: colors.neutral[500] },
  segmentTextActive: { color: colors.text },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  switchLabel: { ...typography.bodyMedium, color: colors.text },
  button: {
    backgroundColor: colors.saffron[500],
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.md,
    alignItems: "center",
    marginTop: spacing.md,
  },
  buttonOutline: { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.saffron[500] },
  buttonDanger: { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.semantic.danger },
  buttonDim: { opacity: 0.55 },
  buttonText: { ...typography.bodyMedium, color: colors.neutral[0] },
  buttonTextOutline: { color: colors.saffron[600] },
  buttonTextDanger: { color: colors.semantic.danger },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.lg,
    gap: spacing.xs,
  },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl },
  pill: { alignSelf: "flex-start", borderRadius: radii.full, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  pillText: { ...typography.label, fontSize: 11 },
});
