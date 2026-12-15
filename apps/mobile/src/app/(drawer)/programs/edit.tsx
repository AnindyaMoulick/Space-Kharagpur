import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { usePrograms, useProfile, useSaveProgram } from "@space-kharagpur/api";
import { radii, spacing, typography } from "@space-kharagpur/ui";
import { KeyboardAwareScrollView } from "../../../components/keyboard";
import { useThemedStyles } from "../../../theme/ThemeProvider";
import type { AppTheme } from "../../../theme/themes";
import {
  CharCounter,
  DateField,
  FormButton,
  FormHint,
  FormInput,
  FormLabel,
  TimeField,
} from "../../../components/homeContent/formParts";
import { TabSwitch } from "../../../components/homeContent/listParts";
import { WEEKDAY_NAMES } from "../../../components/home/ProgramsSection";
import { confirmDestructive } from "../../../utils/confirm";

const TITLE_MAX = 80;
const VENUE_MAX = 120;
const DETAILS_MAX = 500;

type Repeat = "weekly" | "once";
const REPEAT_TABS = [
  { key: "weekly", label: "Every week" },
  { key: "once", label: "One date" },
] as const;

/** Add or edit a program. Admins only (RLS refuses anyone else). No images. */
export default function EditProgramScreen() {
  const styles = useThemedStyles(makeStyles);
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { isAdmin } = useProfile();
  const { data } = usePrograms();
  const existing = id ? data?.find((p) => p.id === id) : undefined;
  const save = useSaveProgram();

  const [title, setTitle] = useState(existing?.title ?? "");
  const [repeat, setRepeat] = useState<Repeat>(existing?.program_date ? "once" : "weekly");
  const [weekday, setWeekday] = useState<number | null>(existing?.weekday ?? null);
  const [programDate, setProgramDate] = useState<string | null>(existing?.program_date ?? null);
  const [startTime, setStartTime] = useState<string | null>(existing?.start_time ?? null);
  const [endTime, setEndTime] = useState<string | null>(existing?.end_time ?? null);
  const [venue, setVenue] = useState(existing?.venue ?? "");
  const [details, setDetails] = useState(existing?.details ?? "");
  const [tried, setTried] = useState(false);

  // Fill the fields once the item arrives (e.g. opened before the list loaded).
  const [filledFor, setFilledFor] = useState(existing?.id ?? null);
  if (existing && filledFor !== existing.id) {
    setFilledFor(existing.id);
    setTitle(existing.title);
    setRepeat(existing.program_date ? "once" : "weekly");
    setWeekday(existing.weekday);
    setProgramDate(existing.program_date);
    setStartTime(existing.start_time);
    setEndTime(existing.end_time);
    setVenue(existing.venue ?? "");
    setDetails(existing.details ?? "");
  }

  useEffect(() => {
    navigation.setOptions({ title: existing ? "Edit Program" : "New Program" });
  }, [navigation, existing]);

  if (!isAdmin) {
    return (
      <View style={styles.centered}>
        <Text style={styles.message}>Only admins can add or edit programs.</Text>
      </View>
    );
  }
  if (id && !existing) {
    return (
      <View style={styles.centered}>
        <Text style={styles.message}>This program couldn&apos;t be found. It may have been deleted.</Text>
      </View>
    );
  }

  const dirty =
    title !== (existing?.title ?? "") ||
    weekday !== (existing?.weekday ?? null) ||
    programDate !== (existing?.program_date ?? null) ||
    startTime !== (existing?.start_time ?? null) ||
    endTime !== (existing?.end_time ?? null) ||
    venue !== (existing?.venue ?? "") ||
    details !== (existing?.details ?? "");

  const errors = {
    title: !title.trim()
      ? "Enter the program name."
      : title.length > TITLE_MAX
        ? `Keep it under ${TITLE_MAX} characters.`
        : null,
    day:
      repeat === "weekly" && weekday === null
        ? "Choose the day of the week."
        : repeat === "once" && !programDate
          ? "Choose the date."
          : null,
    start: !startTime ? "Choose the start time." : null,
    end: endTime && startTime && endTime <= startTime ? "End time must be after the start time." : null,
    venue: venue.length > VENUE_MAX ? `Keep it under ${VENUE_MAX} characters.` : null,
    details: details.length > DETAILS_MAX ? `Keep it under ${DETAILS_MAX} characters.` : null,
  };
  const valid = !Object.values(errors).some(Boolean);

  const onCancel = async () => {
    if (dirty && !(await confirmDestructive("Discard changes?", "What you entered will be lost.", "Discard"))) return;
    router.back();
  };

  const onSave = async () => {
    setTried(true);
    if (!valid || !startTime) return;
    try {
      await save.mutateAsync({
        existing,
        title: title.trim(),
        weekday: repeat === "weekly" ? weekday : null,
        programDate: repeat === "once" ? programDate : null,
        startTime,
        endTime,
        venue: venue.trim() || null,
        details: details.trim() || null,
      });
      Alert.alert(existing ? "Program updated" : "Program added", "Everyone will see it on the home screen.");
      router.back();
    } catch (e) {
      Alert.alert("Couldn't save", e instanceof Error ? e.message : String(e));
    }
  };

  const err = (message: string | null) => (tried && message ? <FormHint tone="error">{message}</FormHint> : null);

  return (
    <KeyboardAwareScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <FormLabel required>Program name</FormLabel>
      <FormInput value={title} onChangeText={setTitle} placeholder="e.g. Sunday Love Feast" maxLength={TITLE_MAX + 20} />
      <CharCounter value={title} max={TITLE_MAX} />
      {err(errors.title)}

      <FormLabel required>When</FormLabel>
      <View style={styles.repeatTabs}>
        <TabSwitch value={repeat} tabs={REPEAT_TABS} onChange={setRepeat} />
      </View>
      {repeat === "weekly" ? (
        <View style={styles.weekdays} accessibilityRole="radiogroup">
          {WEEKDAY_NAMES.map((name, i) => {
            const selected = weekday === i;
            return (
              <Pressable
                key={name}
                onPress={() => setWeekday(i)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={name}
                style={[styles.dayChip, selected && styles.dayChipSelected]}
              >
                <Text style={[styles.dayChipText, selected && styles.dayChipTextSelected]}>{name.slice(0, 3)}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <DateField value={programDate} onChange={setProgramDate} />
      )}
      {err(errors.day)}

      <FormLabel required>Start time</FormLabel>
      <TimeField value={startTime} onChange={setStartTime} placeholder="Add a time" />
      {err(errors.start)}

      <FormLabel>End time</FormLabel>
      <TimeField value={endTime} onChange={setEndTime} />
      {err(errors.end)}

      <FormLabel>Venue</FormLabel>
      <FormInput value={venue} onChangeText={setVenue} placeholder="e.g. Temple hall" maxLength={VENUE_MAX + 20} />
      {err(errors.venue)}

      <FormLabel>Details</FormLabel>
      <FormInput
        value={details}
        onChangeText={setDetails}
        placeholder="Optional: speaker, topic, prasadam…"
        multiline
        maxLength={DETAILS_MAX + 50}
      />
      <CharCounter value={details} max={DETAILS_MAX} />
      {err(errors.details)}

      <View style={styles.buttons}>
        <FormButton title="Cancel" variant="outline" onPress={onCancel} disabled={save.isPending} />
        <FormButton title="Save" onPress={onSave} loading={save.isPending} />
      </View>
    </KeyboardAwareScrollView>
  );
}

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: t.background,
    },
    content: {
      padding: spacing.lg,
      paddingBottom: spacing.xxxl,
    },
    // TabSwitch carries its own page padding; cancel it inside the form.
    repeatTabs: {
      marginHorizontal: -spacing.lg,
    },
    weekdays: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
    },
    dayChip: {
      minWidth: 44,
      minHeight: 44,
      paddingHorizontal: spacing.md,
      borderRadius: radii.full,
      borderWidth: 1,
      borderColor: t.divider,
      backgroundColor: t.surface,
      alignItems: "center",
      justifyContent: "center",
    },
    dayChipSelected: {
      backgroundColor: t.accent,
      borderColor: t.accent,
    },
    dayChipText: {
      ...typography.bodyMedium,
      color: t.text,
    },
    dayChipTextSelected: {
      color: t.buttonText,
    },
    buttons: {
      flexDirection: "row",
      gap: spacing.md,
      marginTop: spacing.xl,
      marginBottom: spacing.sm,
    },
    centered: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.xl,
      backgroundColor: t.background,
    },
    message: {
      ...typography.body,
      color: t.textSecondary,
      textAlign: "center",
    },
  });
