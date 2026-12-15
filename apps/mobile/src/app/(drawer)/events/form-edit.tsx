import { useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import {
  cloneQuestions,
  newQuestionId,
  useAllForms,
  useDeleteForm,
  useEvent,
  useForm,
  useSaveForm,
  type EventForm,
  type FormQuestion,
  type OptionalRegistrationField,
  type FormStatus,
  type QuestionType,
  useCan,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { KeyboardAwareScrollView } from "../../../components/keyboard";
import { DateTimeField } from "../../../components/homeContent/formParts";
import { Button, Card, Centered, Hint, Input, Label, Segmented, SwitchRow, formStyles } from "../../../components/forms/ui";
import { AddOptionButton } from "../../../components/forms/OptionListEditor";
import { FIXED_REGISTRATION_FIELDS, QUESTION_TYPES, questionTypeHasOptions } from "../../../constants/forms";
import { fromLocalInput, toLocalInput } from "../../../utils/dateTime";

const STATUS_OPTIONS: readonly { value: FormStatus; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
];

/**
 * Create or edit a form. New forms first ask where to start: blank (the
 * fixed fields only) or a copy of any earlier form's questions — the
 * "Master Template" idea, without a separate template to maintain.
 */
type Draft = {
  title: string;
  description: string;
  status: FormStatus;
  deadline: string;
  askSeva: boolean;
  askPrasad: boolean;
  hiddenFields: OptionalRegistrationField[];
  /** Category options (saved as forms.positions). */
  positions: string[];
  questions: FormQuestion[];
  sourceFormId: string | null;
};

/** Standard fields an admin can switch off per form. Name and Email always stay. */
const OPTIONAL_FIELDS: { key: OptionalRegistrationField; label: string }[] = [
  { key: "phone", label: "Phone" },
  { key: "roll_no", label: "Roll No" },
  { key: "hall", label: "Hall" },
  { key: "year", label: "Year" },
  { key: "position", label: "Category" },
  { key: "category", label: "Group" },
];

/** Category options a new form starts with; editable per form. */
const DEFAULT_CATEGORIES = ["Student", "Faculty", "Staff", "Congregation Devotee", "Others"];

export default function FormEditScreen() {
  const params = useLocalSearchParams<{ eventId?: string; formId?: string }>();
  const isEditing = Boolean(params.formId);
  const canManage = useCan().can("manage_events");
  const existing = useForm(params.formId);
  const eventId = params.eventId ?? existing.data?.event_id ?? undefined;
  const event = useEvent(eventId);
  const allForms = useAllForms();
  // For a new form: chosen on the "Start from…" step.
  const [startDraft, setStartDraft] = useState<Draft | null>(null);

  const copyableForms = useMemo(
    () => (allForms.data ?? []).filter((f) => f.kind === "registration").slice(0, 30),
    [allForms.data],
  );

  if (!canManage) return <Centered>You don’t have permission to build forms.</Centered>;

  if (isEditing) {
    const f = existing.data;
    if (!f) return <Centered>Loading…</Centered>;
    return (
      <FormEditor
        key={f.id}
        formId={f.id}
        eventId={eventId}
        eventName={event.data?.name}
        existing={f}
        initial={{
          title: f.title,
          description: f.description ?? "",
          status: f.status,
          deadline: toLocalInput(f.deadline),
          askSeva: f.ask_seva,
          askPrasad: f.ask_prasad,
          hiddenFields: f.hidden_fields ?? [],
          positions: f.positions?.length ? f.positions : DEFAULT_CATEGORIES,
          questions: f.questions ?? [],
          sourceFormId: f.source_form_id,
        }}
      />
    );
  }

  if (startDraft) {
    return <FormEditor eventId={eventId} eventName={event.data?.name} initial={startDraft} />;
  }

  const startFrom = (source: EventForm | null) =>
    setStartDraft({
      title: event.data ? `${event.data.name} Registration` : "Registration",
      description: source?.description ?? "",
      status: "open",
      deadline: "",
      askSeva: source?.ask_seva ?? true,
      askPrasad: source?.ask_prasad ?? true,
      hiddenFields: source?.hidden_fields ?? [],
      positions: source?.positions?.length ? [...source.positions] : DEFAULT_CATEGORIES,
      questions: source ? cloneQuestions(source.questions ?? []) : [],
      sourceFormId: source?.id ?? null,
    });

  return (
    <ScrollView style={formStyles.screen} contentContainerStyle={formStyles.content}>
      <Stack.Screen options={{ title: "New Form" }} />
      <Text style={styles.heading}>Start from…</Text>
      <Pressable style={styles.choice} onPress={() => startFrom(null)} accessibilityRole="button">
        <Text style={styles.choiceTitle}>Blank form</Text>
        <Text style={styles.choiceMeta}>Just the standard fields ({FIXED_REGISTRATION_FIELDS.join(", ")})</Text>
      </Pressable>
      {copyableForms.length > 0 ? <Text style={styles.subheading}>{"Or copy an earlier form's questions"}</Text> : null}
      {copyableForms.map((f) => (
        <Pressable key={f.id} style={styles.choice} onPress={() => startFrom(f)} accessibilityRole="button">
          <Text style={styles.choiceTitle}>{f.title}</Text>
          <Text style={styles.choiceMeta}>
            {(f.questions ?? []).length} custom question{(f.questions ?? []).length === 1 ? "" : "s"}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function FormEditor({
  formId,
  eventId,
  eventName,
  existing,
  initial,
}: {
  formId?: string;
  eventId?: string;
  eventName?: string;
  existing?: EventForm;
  initial: Draft;
}) {
  const isEditing = Boolean(formId);
  const saveForm = useSaveForm();
  const deleteForm = useDeleteForm();
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [status, setStatus] = useState<FormStatus>(initial.status);
  const [deadline, setDeadline] = useState(initial.deadline);
  const [askSeva, setAskSeva] = useState(initial.askSeva);
  const [askPrasad, setAskPrasad] = useState(initial.askPrasad);
  const [hiddenFields, setHiddenFields] = useState<OptionalRegistrationField[]>(initial.hiddenFields);
  const toggleField = (key: OptionalRegistrationField, include: boolean) =>
    setHiddenFields((hidden) => (include ? hidden.filter((k) => k !== key) : [...new Set([...hidden, key])]));
  const [positions, setPositions] = useState<string[]>(initial.positions);
  const [questions, setQuestions] = useState<FormQuestion[]>(initial.questions);
  const sourceFormId = initial.sourceFormId;

  const updateQuestion = (id: string, patch: Partial<FormQuestion>) =>
    setQuestions((qs) => qs.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  const moveQuestion = (index: number, delta: -1 | 1) =>
    setQuestions((qs) => {
      const next = [...qs];
      const target = index + delta;
      if (target < 0 || target >= next.length) return qs;
      [next[index], next[target]] = [next[target] as FormQuestion, next[index] as FormQuestion];
      return next;
    });
  const removeQuestion = (id: string) => setQuestions((qs) => qs.filter((q) => q.id !== id));
  const addQuestion = () =>
    setQuestions((qs) => [...qs, { id: newQuestionId(), type: "short_text", label: "", required: false }]);

  const handleSave = () => {
    const parsedDeadline = fromLocalInput(deadline);
    if (parsedDeadline === undefined) {
      Alert.alert("Check the deadline", "Pick the deadline's date and time again, or clear it.");
      return;
    }
    const cleaned: FormQuestion[] = [];
    for (const [i, q] of questions.entries()) {
      const label = q.label.trim();
      if (!label) {
        Alert.alert("Question without text", `Question ${i + 1} needs its question text.`);
        return;
      }
      if (questionTypeHasOptions(q.type)) {
        const options = (q.options ?? []).map((o) => o.trim()).filter(Boolean);
        if (options.length < 2) {
          Alert.alert("Add options", `“${label}” needs at least 2 options.`);
          return;
        }
        cleaned.push({ id: q.id, type: q.type, label, required: q.required, options: [...new Set(options)] });
      } else {
        cleaned.push({ id: q.id, type: q.type, label, required: q.required });
      }
    }

    saveForm.mutate(
      {
        id: formId,
        ...(isEditing ? {} : { event_id: eventId ?? null, kind: "registration" as const, source_form_id: sourceFormId }),
        title: title.trim(),
        description: description.trim() || null,
        status,
        deadline: parsedDeadline,
        ask_seva: askSeva,
        ask_prasad: askPrasad,
        hidden_fields: hiddenFields,
        positions,
        questions: cleaned,
      },
      {
        onSuccess: (saved) => {
          if (isEditing) router.back();
          else router.replace(`/events/share?formId=${saved.id}`);
        },
        onError: (error) => Alert.alert("Couldn't save", error instanceof Error ? error.message : "Please try again."),
      },
    );
  };

  const handleDelete = () => {
    const f = existing;
    if (!f) return;
    Alert.alert("Delete this form?", "Its link stops working and all of its registrations are deleted too.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () =>
          deleteForm.mutate(f, {
            onSuccess: () => router.back(),
            onError: (error) => Alert.alert("Couldn't delete", error instanceof Error ? error.message : ""),
          }),
      },
    ]);
  };

  return (
    <KeyboardAwareScrollView style={formStyles.screen} contentContainerStyle={formStyles.content}>
      <Stack.Screen options={{ title: isEditing ? "Edit Form" : "New Form" }} />
      {eventName ? <Text style={styles.eventName}>For: {eventName}</Text> : null}

      <Label>Form title</Label>
      <Input value={title} onChangeText={setTitle} placeholder="e.g. Ram Navami Registration" />
      <Label>Description (shown at the top of the form)</Label>
      <Input value={description} onChangeText={setDescription} placeholder="Optional" multiline />

      <Label>Accepting responses</Label>
      <Segmented value={status} options={STATUS_OPTIONS} onChange={setStatus} />
      <Label>Deadline</Label>
      <DateTimeField value={deadline} onChange={setDeadline} clearable datePlaceholder="No deadline" defaultTime="23:59" />
      <Hint>After the deadline the form stops accepting responses on its own.</Hint>

      <Card>
        <Text style={styles.cardTitle}>Standard fields</Text>
        <Text style={styles.choiceMeta}>
          Name and Email are always asked and required. Switch off any others this form doesn’t need.{" "}
          {hiddenFields.includes("roll_no")
            ? "Same email twice = duplicate."
            : "Same email or roll number twice = duplicate."}
        </Text>
        {OPTIONAL_FIELDS.map((field) => (
          <SwitchRow
            key={field.key}
            label={field.label}
            value={!hiddenFields.includes(field.key)}
            onChange={(include) => toggleField(field.key, include)}
          />
        ))}
        {!hiddenFields.includes("position") ? (
          <View style={styles.categoryRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.categoryLabel}>Category options (required on the form)</Text>
              <Text style={styles.choiceMeta}>{positions.join(", ")}</Text>
              <Text style={styles.choiceMeta}>Anyone not a Student is also asked how many family members are coming.</Text>
            </View>
            <AddOptionButton
              label="Category"
              options={positions}
              onSave={async (next) => {
                if (next.length === 0) {
                  Alert.alert("Keep at least one", "The Category field needs at least one option.");
                  return;
                }
                setPositions(next);
              }}
            />
          </View>
        ) : null}
        <SwitchRow label="Ask prasad choice" hint="Normal prasad or phalahar (Ekadashi)" value={askPrasad} onChange={setAskPrasad} />
        <SwitchRow
          label="Ask seva sign-up"
          hint="Lists the seva types set for this event (Phase 5)"
          value={askSeva}
          onChange={setAskSeva}
        />
      </Card>

      <Text style={styles.heading}>Your questions</Text>
      {questions.length === 0 ? <Hint>No custom questions yet.</Hint> : null}
      {questions.map((q, index) => (
        <QuestionEditor
          key={q.id}
          index={index}
          total={questions.length}
          question={q}
          onChange={(patch) => updateQuestion(q.id, patch)}
          onMove={(delta) => moveQuestion(index, delta)}
          onRemove={() => removeQuestion(q.id)}
        />
      ))}
      <Button title="+ Add question" variant="outline" onPress={addQuestion} />

      {isEditing ? (
        <Hint>
          Editing questions doesn’t change answers already submitted — each response keeps the question text it was
          answered with.
        </Hint>
      ) : null}
      <Button
        title={saveForm.isPending ? "Saving…" : isEditing ? "Save form" : "Create form"}
        onPress={handleSave}
        disabled={!title.trim() || saveForm.isPending}
      />
      {isEditing ? <Button title="Delete form" variant="danger" onPress={handleDelete} /> : null}
    </KeyboardAwareScrollView>
  );
}

function QuestionEditor({
  index,
  total,
  question,
  onChange,
  onMove,
  onRemove,
}: {
  index: number;
  total: number;
  question: FormQuestion;
  onChange: (patch: Partial<FormQuestion>) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}) {
  const hasOptions = questionTypeHasOptions(question.type);
  return (
    <View style={styles.question}>
      <View style={styles.questionHeader}>
        <Text style={styles.questionNumber}>Question {index + 1}</Text>
        <IconButton label="↑" onPress={() => onMove(-1)} disabled={index === 0} />
        <IconButton label="↓" onPress={() => onMove(1)} disabled={index === total - 1} />
        <IconButton label="✕" onPress={onRemove} />
      </View>
      <Input value={question.label} onChangeText={(label) => onChange({ label })} placeholder="Question text" />
      <View style={styles.typeChips}>
        {QUESTION_TYPES.map((t) => (
          <Pressable
            key={t.value}
            onPress={() =>
              onChange({
                type: t.value as QuestionType,
                options: t.hasOptions ? (question.options?.length ? question.options : ["", ""]) : undefined,
              })
            }
            style={[styles.chip, question.type === t.value && styles.chipActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: question.type === t.value }}
          >
            <Text style={[styles.chipText, question.type === t.value && styles.chipTextActive]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>
      {hasOptions ? (
        <>
          <Text style={styles.optionsTitle}>Options</Text>
          {(question.options ?? []).map((option, i, all) => (
            <View key={i} style={styles.optionRow}>
              <View style={styles.optionInput}>
                <Input
                  value={option}
                  onChangeText={(text) => onChange({ options: all.map((o, j) => (j === i ? text : o)) })}
                  placeholder={`Option ${i + 1}`}
                />
              </View>
              <IconButton label="✕" onPress={() => onChange({ options: all.filter((_, j) => j !== i) })} />
            </View>
          ))}
          <Pressable
            onPress={() => onChange({ options: [...(question.options ?? []), ""] })}
            style={styles.addOption}
            accessibilityRole="button"
            accessibilityLabel="Add an option"
          >
            <Text style={styles.addOptionText}>＋ Add option</Text>
          </Pressable>
        </>
      ) : null}
      <SwitchRow label="Required" value={question.required} onChange={(required) => onChange({ required })} />
    </View>
  );
}

function IconButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={[styles.iconButton, disabled && { opacity: 0.3 }]}
      accessibilityRole="button"
    >
      <Text style={styles.iconText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  heading: { ...typography.h3, color: colors.text, marginTop: spacing.lg },
  subheading: { ...typography.label, color: colors.neutral[600], marginTop: spacing.lg },
  eventName: { ...typography.caption, color: colors.neutral[600] },
  cardTitle: { ...typography.bodyMedium, color: colors.text },
  choice: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.lg,
    gap: 2,
  },
  choiceTitle: { ...typography.cardTitle, color: colors.text },
  choiceMeta: { ...typography.caption, color: colors.neutral[600] },
  categoryRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm },
  categoryLabel: { ...typography.label, color: colors.text },
  optionsTitle: { ...typography.caption, color: colors.neutral[600], marginTop: spacing.xs },
  optionRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  optionInput: { flex: 1 },
  addOption: { alignSelf: "flex-start", paddingVertical: spacing.sm },
  addOptionText: { ...typography.bodyMedium, color: colors.saffron[700] },
  question: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.md,
    gap: spacing.sm,
  },
  questionHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  questionNumber: { ...typography.label, color: colors.neutral[600], flex: 1 },
  iconButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.neutral[100],
    alignItems: "center",
    justifyContent: "center",
  },
  iconText: { fontSize: 14, color: colors.text },
  typeChips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  chip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.full,
    backgroundColor: colors.neutral[100],
  },
  chipActive: { backgroundColor: colors.saffron[500] },
  chipText: { ...typography.caption, color: colors.neutral[700] },
  chipTextActive: { color: colors.neutral[0] },
});
