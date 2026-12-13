import { useEffect, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { KeyboardAvoidingView } from "../keyboard";
import { useWindowBottomInset } from "../safeArea";
import {
  useCreateDailySeva,
  useProfile,
  type SevaCategory,
  type SevaEligibility,
  type SevaShift,
  useCan,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import {
  CATEGORY_LABELS,
  CATEGORY_OPTIONS,
  ELIGIBILITY_OPTIONS,
  SHIFT_DEFAULT_TIMES,
  SHIFT_OPTIONS,
  formatFullDate,
} from "../../constants/dailySeva";
import { SelectField } from "./SelectField";
import { TimeField } from "./TimeField";

type Props = {
  visible: boolean;
  /** The day the schedule is currently showing — the new seva lands on it. */
  sevaDate: string;
  onClose: () => void;
  /** Fired after a successful save so the schedule behind the sheet can confirm it. */
  onAdded?: (title: string) => void;
};

/**
 * Admin-only "Add Seva" form. Rendered as a modal rather than a pushed route
 * so the admin stays on the day they were looking at — the new card appears
 * under its shift header behind the sheet as soon as it saves.
 */
export function AddSevaModal({ visible, sevaDate, onClose, onAdded }: Props) {
  const bottomInset = useWindowBottomInset();
  const { devotee } = useProfile();
  const canManage = useCan().can("manage_seva");
  const createSeva = useCreateDailySeva();

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<SevaCategory>("kitchen_prep");
  const [subcategory, setSubcategory] = useState("");
  const [shift, setShift] = useState<SevaShift>("morning");
  const [startTime, setStartTime] = useState(SHIFT_DEFAULT_TIMES.morning.start);
  const [endTime, setEndTime] = useState(SHIFT_DEFAULT_TIMES.morning.end);
  const [capacity, setCapacity] = useState("");
  const [eligibility, setEligibility] = useState<SevaEligibility>("open_to_all");
  const [isUrgent, setIsUrgent] = useState(false);
  /**
   * Shown inline above the submit button. Deliberately not Alert.alert:
   * react-native-web's Alert is a hard no-op (see utils/confirm.ts), so an
   * alert-based failure message means the admin taps "Add seva" on the web
   * build and sees absolutely nothing happen.
   */
  const [formError, setFormError] = useState<string | null>(null);

  // Reopening the sheet should be a blank form, not whatever was half-typed
  // before it was dismissed.
  useEffect(() => {
    if (!visible) return;
    setTitle("");
    setCategory("kitchen_prep");
    setSubcategory("");
    setShift("morning");
    setStartTime(SHIFT_DEFAULT_TIMES.morning.start);
    setEndTime(SHIFT_DEFAULT_TIMES.morning.end);
    setCapacity("");
    setEligibility("open_to_all");
    setIsUrgent(false);
    setFormError(null);
  }, [visible]);

  // Picking a shift prefills its published window. The times stay editable —
  // a seva can legitimately run for part of a shift — this just means the
  // common case is zero taps.
  const handleShiftChange = (next: SevaShift) => {
    setShift(next);
    setStartTime(SHIFT_DEFAULT_TIMES[next].start);
    setEndTime(SHIFT_DEFAULT_TIMES[next].end);
  };

  if (!canManage) return null;

  const parsedCapacity = Number.parseInt(capacity, 10);

  /** Returns the first thing wrong with the form, or null when it's ready to save. */
  const validate = (): string | null => {
    if (title.trim().length === 0) return "Give the seva a title.";
    if (capacity.trim().length === 0) return "Set how many slots this seva has.";
    if (!Number.isInteger(parsedCapacity) || parsedCapacity < 1) {
      return "Capacity has to be a whole number of at least 1.";
    }
    // String compare is safe here: both are zero-padded 24-hour "HH:MM".
    if (endTime <= startTime) return "The end time has to be after the start time.";
    return null;
  };

  const handleSubmit = () => {
    // The button stays pressable even when the form is incomplete, and says
    // what's missing. A disabled button is silent — which is exactly what
    // "I tapped Add and nothing happened" looks like from the admin's side.
    const problem = validate();
    if (problem) {
      setFormError(problem);
      return;
    }
    setFormError(null);

    createSeva.mutate(
      {
        seva_date: sevaDate,
        shift,
        title: title.trim(),
        category,
        // Blank means "just use the category label" — that's what the card
        // falls back to, so storing the label again would be duplication.
        subcategory: subcategory.trim() || null,
        start_time: startTime,
        end_time: endTime,
        capacity: parsedCapacity,
        eligibility,
        is_urgent: isUrgent,
        created_by: devotee?.id ?? null,
      },
      {
        onSuccess: (created) => {
          onAdded?.(created.title);
          onClose();
        },
        onError: (error) => {
          // Surfaces the real PostgREST message — "permission denied",
          // "Could not find the table … in the schema cache" (migration not
          // run yet), and so on. Guessing at a friendlier wording here would
          // hide the one detail that says what to fix.
          setFormError(
            error instanceof Error ? `Couldn't add seva: ${error.message}` : "Couldn't add seva. Please try again.",
          );
        },
      },
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.scrim}
      >
        {/* A Modal draws in its own edge-to-edge window, so the sheet keeps
            its last field and button above the navigation bar itself. */}
        <View style={[styles.sheet, { paddingBottom: bottomInset }]}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.headerTitle}>Add Seva</Text>
              <Text style={styles.headerSubtitle}>{formatFullDate(sevaDate)}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose}>
              <Text style={styles.close}>✕</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
            <View>
              <Text style={styles.label}>Title</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Sabji Cutting"
                placeholderTextColor={colors.neutral[400]}
                value={title}
                onChangeText={setTitle}
              />
            </View>

            <SelectField
              label="Category"
              value={category}
              options={CATEGORY_OPTIONS}
              onChange={setCategory}
            />

            <View>
              <Text style={styles.label}>Sub-category (optional)</Text>
              <TextInput
                style={styles.input}
                placeholder={CATEGORY_LABELS[category]}
                placeholderTextColor={colors.neutral[400]}
                value={subcategory}
                onChangeText={setSubcategory}
              />
              <Text style={styles.hint}>
                The line under the title on the card. Leave blank to use the category name — set it for
                narrower labels like "Next Day Prep" or "Night Closure".
              </Text>
            </View>

            <SelectField label="Shift" value={shift} options={SHIFT_OPTIONS} onChange={handleShiftChange} />

            <View style={styles.timeRow}>
              <TimeField label="Start time" value={startTime} onChange={setStartTime} />
              <TimeField label="End time" value={endTime} onChange={setEndTime} />
            </View>

            <View>
              <Text style={styles.label}>Total slot capacity</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 10"
                placeholderTextColor={colors.neutral[400]}
                value={capacity}
                onChangeText={setCapacity}
                keyboardType="number-pad"
              />
              <Text style={styles.hint}>
                A hard cap — once it's reached the card reads FULL and no one else can book it.
              </Text>
            </View>

            <SelectField
              label="Eligibility badge"
              value={eligibility}
              options={ELIGIBILITY_OPTIONS}
              onChange={setEligibility}
            />

            <View style={styles.switchRow}>
              <View style={styles.switchText}>
                <Text style={styles.label}>Mark as urgent</Text>
                <Text style={styles.hint}>
                  Tags the card "URGENT NEED" while slots remain. Not derived from how full it is — a
                  half-empty seva is only urgent if it can't run short-staffed.
                </Text>
              </View>
              <Switch
                value={isUrgent}
                onValueChange={setIsUrgent}
                trackColor={{ false: colors.neutral[200], true: colors.saffron[300] }}
                thumbColor={isUrgent ? colors.saffron[500] : colors.neutral[0]}
              />
            </View>

            {formError ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>{formError}</Text>
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              disabled={createSeva.isPending}
              onPress={handleSubmit}
              style={({ pressed }) => [styles.submitButton, pressed && styles.submitButtonPressed]}
            >
              <Text style={styles.submitButtonText}>
                {createSeva.isPending ? "Adding…" : "Add seva to this day"}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.35)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingTop: spacing.lg,
    maxHeight: "92%",
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  headerText: {
    flex: 1,
  },
  headerTitle: {
    ...typography.h2,
    color: colors.primary,
  },
  headerSubtitle: {
    ...typography.caption,
    color: colors.textBody,
  },
  close: {
    ...typography.h3,
    color: colors.textBody,
    paddingHorizontal: spacing.sm,
  },
  form: {
    padding: spacing.lg,
    paddingTop: 0,
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  label: {
    ...typography.label,
    color: colors.primary,
    marginBottom: spacing.xs,
  },
  input: {
    ...typography.body,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  hint: {
    ...typography.caption,
    color: colors.textBody,
    marginTop: spacing.xs,
  },
  timeRow: {
    flexDirection: "row",
    gap: spacing.md,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  switchText: {
    flex: 1,
  },
  submitButton: {
    marginTop: spacing.sm,
    backgroundColor: colors.saffron[500],
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  submitButtonPressed: {
    opacity: 0.85,
  },
  errorBanner: {
    backgroundColor: "rgba(181, 52, 31, 0.10)",
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.semantic.danger,
    padding: spacing.md,
  },
  errorText: {
    ...typography.body,
    color: colors.semantic.danger,
  },
  submitButtonText: {
    ...typography.bodyMedium,
    color: colors.surface,
  },
});
