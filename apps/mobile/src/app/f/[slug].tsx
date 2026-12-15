import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import {
  submitPublicForm,
  useCan,
  usePublicForm,
  useSaveFormList,
  useSaveFormPositions,
  useSaveQuestionOptions,
  type FormListSettings,
  type FormQuestion,
  type PrasadChoice,
  type OptionalRegistrationField,
  type PublicForm,
  type SubmitFormResult,
} from "@space-kharagpur/api";
import { colors, fontFamily, radii, spacing, typography } from "@space-kharagpur/ui";
import { KeyboardAwareScrollView } from "../../components/keyboard";
import { Input } from "../../components/forms/ui";
import { QrCode } from "../../components/forms/QrCode";
import { AddOptionButton } from "../../components/forms/OptionListEditor";
import { formatDateTime } from "../../utils/dateTime";

type AnswerValue = string | number | string[] | null;

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MAX_FAMILY = 10;
const isStudent = (category: string | null) => category?.trim().toLowerCase() === "student";

/**
 * The public form page: what a form's link and QR open. Works without
 * signing in (the database functions behind it are open to anyone but only
 * accept valid answers to an open form). Mainly used in a phone browser.
 */
export default function PublicFormScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const form = usePublicForm(slug);

  if (form.isLoading) return <Message title="Loading…" />;
  if (form.error) return <Message title="Couldn’t open this form" body="Check your internet connection and try again." />;
  if (!form.data) return <Message title="Form not found" body="This link may be mistyped, or the form was removed." />;
  if (!form.data.accepting) {
    return (
      <Message
        title={form.data.title}
        body="This form is no longer accepting responses."
        footer={form.data.event ? form.data.event.name : undefined}
      />
    );
  }
  return <FormBody slug={slug} form={form.data} />;
}

function FormBody({ slug, form }: { slug: string; form: PublicForm }) {
  const isRegistration = form.kind === "registration";
  // Standard fields the admin switched off for this form are not shown.
  const asks = (field: OptionalRegistrationField) => !(form.hidden_fields ?? []).includes(field);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [rollNo, setRollNo] = useState("");
  const [hall, setHall] = useState<string | null>(null);
  const [year, setYear] = useState<string | null>(null);
  const [position, setPosition] = useState<string | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  // Family members coming along: asked only once a non-student Category is chosen.
  const [familyCount, setFamilyCount] = useState("");
  const [prasad, setPrasad] = useState<PrasadChoice | null>(null);
  const [seva, setSeva] = useState<string[]>([]);
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  // Bots fill every field; people never see this one.
  const [honeypot, setHoneypot] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<SubmitFormResult | null>(null);
  // Admins (manage_events) get a "+" beside each dropdown to add, rename or
  // delete its options. Everyone else only sees the choices.
  const canManage = useCan().can("manage_events");
  const saveList = useSaveFormList();
  const saveQuestionOptions = useSaveQuestionOptions();
  const savePositions = useSaveFormPositions();
  const listEditor = (key: keyof FormListSettings, label: string, options: string[]) =>
    canManage ? (
      <AddOptionButton
        label={label}
        options={options}
        onSave={async (values) => {
          await saveList.mutateAsync({ key, values });
        }}
      />
    ) : undefined;

  if (result) return <Done form={form} result={result} />;

  const asksFamily = isRegistration && asks("position") && position != null && !isStudent(position);
  const chooseCategory = (value: string | null) => {
    setPosition(value);
    // Students don't bring family; a number typed earlier is cleared.
    if (value == null || isStudent(value)) setFamilyCount("");
  };

  const setAnswer = (id: string, value: AnswerValue) => setAnswers((a) => ({ ...a, [id]: value }));

  const validate = (): Record<string, string> => {
    const next: Record<string, string> = {};
    if (isRegistration) {
      if (!name.trim()) next.name = "Please enter your name.";
      if (!EMAIL_RE.test(email.trim())) next.email = "Please enter a valid email address.";
      if (asks("position") && !position) next.position = "Please choose your category.";
      const family = familyCount.trim();
      if (asksFamily && family !== "" && (!/^\d+$/.test(family) || Number(family) > MAX_FAMILY)) {
        next.family = `Enter a whole number from 0 to ${MAX_FAMILY}.`;
      }
    }
    for (const q of form.questions) {
      const v = answers[q.id];
      const empty = v == null || v === "" || (Array.isArray(v) && v.length === 0);
      if (q.required && empty) next[q.id] = "This question is required.";
      if (!empty && q.type === "number" && !Number.isFinite(Number(v))) next[q.id] = "Please enter a number.";
      if (!empty && q.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(String(v))) next[q.id] = "Use YYYY-MM-DD.";
    }
    return next;
  };

  const handleSubmit = async () => {
    const found = validate();
    setErrors(found);
    setSubmitError(null);
    if (Object.keys(found).length > 0) {
      setSubmitError("Please fix the highlighted answers.");
      return;
    }
    if (honeypot) return;
    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        email: email.trim(),
        phone: asks("phone") ? phone.trim() : "",
        roll_no: asks("roll_no") ? rollNo.trim() : "",
        hall: asks("hall") ? hall : null,
        year: asks("year") ? year : null,
        position: asks("position") ? position : null,
        category: asks("category") ? category : null,
        family_count: asksFamily && familyCount.trim() !== "" ? Number(familyCount.trim()) : 0,
        prasad,
        seva_type_ids: seva,
        answers: form.questions.map((q) => ({
          id: q.id,
          label: q.label,
          value: q.type === "number" && answers[q.id] != null && answers[q.id] !== "" ? Number(answers[q.id]) : (answers[q.id] ?? null),
        })),
      };
      setResult(await submitPublicForm(slug, payload));
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAwareScrollView style={styles.screen} contentContainerStyle={styles.content} bottomOffset={80}>
      <Stack.Screen options={{ title: form.title }} />
      <View style={styles.page}>
        <Header form={form} />

        {isRegistration ? (
          <View style={styles.card}>
            <Field label="Name" required error={errors.name}>
              <Input value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
            </Field>
            <Field label="Email" required error={errors.email} hint="Your entry pass is sent here.">
              <Input
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                autoComplete="email"
                textContentType="emailAddress"
              />
            </Field>
            {asks("phone") ? (
              <Field label="Phone">
                <Input value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" />
              </Field>
            ) : null}
            {asks("roll_no") ? (
              <Field label="Roll number">
                <Input value={rollNo} onChangeText={setRollNo} autoCapitalize="characters" autoCorrect={false} />
              </Field>
            ) : null}
            {asks("position") ? (
              <ChoiceField
                label="Category"
                required
                error={errors.position}
                options={form.positions}
                value={position}
                onChange={chooseCategory}
                action={
                  canManage ? (
                    <AddOptionButton
                      label="Category"
                      options={form.positions}
                      onSave={async (positions) => {
                        await savePositions.mutateAsync({ slug, positions });
                      }}
                    />
                  ) : undefined
                }
              />
            ) : null}
            {asksFamily ? (
              <Field
                label="Family members coming WITH you (don’t count yourself)"
                hint="Count only the others coming with you. Example: you + spouse + 2 children → enter 3. Coming alone → leave 0."
                error={errors.family}
              >
                <Input
                  value={familyCount}
                  onChangeText={(t) => setFamilyCount(t.replace(/[^0-9]/g, "").slice(0, 2))}
                  keyboardType="number-pad"
                  inputMode="numeric"
                  maxLength={2}
                  placeholder="0"
                  accessibilityLabel="Family members coming with you, not counting yourself"
                />
                <FamilyTotal value={familyCount} />
              </Field>
            ) : null}
            {asks("hall") ? (
              <ChoiceField
                label="Hall"
                options={form.halls}
                value={hall}
                onChange={setHall}
                action={listEditor("halls", "Hall", form.halls)}
              />
            ) : null}
            {asks("year") ? (
              <ChoiceField
                label="Year"
                options={form.years}
                value={year}
                onChange={setYear}
                action={listEditor("years", "Year", form.years)}
              />
            ) : null}
            {asks("category") ? (
              <ChoiceField
                label="Group"
                options={form.categories}
                value={category}
                onChange={setCategory}
                action={listEditor("categories", "Group", form.categories)}
              />
            ) : null}
            {form.ask_prasad ? (
              <Field label="Prasad">
                <Chips
                  options={["Normal prasad", "Phalahar (Ekadashi)"]}
                  selected={prasad === "normal" ? ["Normal prasad"] : prasad === "phalahar" ? ["Phalahar (Ekadashi)"] : []}
                  onToggle={(o) => setPrasad(o === "Normal prasad" ? (prasad === "normal" ? null : "normal") : prasad === "phalahar" ? null : "phalahar")}
                />
              </Field>
            ) : null}
            {form.ask_seva && form.seva_options.length > 0 ? (
              <Field label="Would you like to help with seva?" hint="Choose any you can do. Admins will confirm.">
                <Chips
                  options={form.seva_options.map((s) => s.name)}
                  selected={form.seva_options.filter((s) => seva.includes(s.id)).map((s) => s.name)}
                  onToggle={(label) => {
                    const id = form.seva_options.find((s) => s.name === label)?.id;
                    if (!id) return;
                    setSeva((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
                  }}
                />
              </Field>
            ) : null}
          </View>
        ) : null}

        {form.questions.length > 0 ? (
          <View style={styles.card}>
            {form.questions.map((q) => (
              <QuestionField
                key={q.id}
                question={q}
                value={answers[q.id] ?? null}
                onChange={(v) => setAnswer(q.id, v)}
                error={errors[q.id]}
                action={
                  canManage && ["dropdown", "single_choice", "multi_choice"].includes(q.type) ? (
                    <AddOptionButton
                      label={q.label}
                      options={q.options ?? []}
                      onSave={async (options) => {
                        await saveQuestionOptions.mutateAsync({ slug, questionId: q.id, options });
                      }}
                    />
                  ) : undefined
                }
              />
            ))}
          </View>
        ) : null}

        <View style={styles.honeypot} aria-hidden>
          <Input value={honeypot} onChangeText={setHoneypot} tabIndex={-1} autoComplete="off" />
        </View>

        {submitError ? <Text style={styles.submitError}>{submitError}</Text> : null}
        <Pressable
          onPress={handleSubmit}
          disabled={submitting}
          accessibilityRole="button"
          style={({ pressed }) => [styles.submit, (pressed || submitting) && { opacity: 0.7 }]}
        >
          <Text style={styles.submitText}>{submitting ? "Submitting…" : "Submit"}</Text>
        </Pressable>
        <Text style={styles.footer}>Space Kharagpur · IIT Kharagpur ISKCON community</Text>
      </View>
    </KeyboardAwareScrollView>
  );
}

function Header({ form }: { form: PublicForm }) {
  return (
    <View style={[styles.card, styles.headerCard]}>
      <Text style={styles.title}>{form.title}</Text>
      {form.event ? (
        <Text style={styles.eventLine}>
          {form.event.name} · {formatDateTime(form.event.starts_at)}
          {form.event.venue ? ` · ${form.event.venue}` : ""}
        </Text>
      ) : null}
      {form.description ? <Text style={styles.description}>{form.description}</Text> : null}
      {form.deadline ? <Text style={styles.deadline}>Closes {formatDateTime(form.deadline)}</Text> : null}
      <Text style={styles.requiredNote}>* Required</Text>
    </View>
  );
}

function Field({
  label,
  required,
  hint,
  error,
  action,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  /** Shown beside the label (the admin "+" on dropdowns). */
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, styles.labelText]}>
          {label}
          {required ? <Text style={styles.star}> *</Text> : null}
        </Text>
        {action}
      </View>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      {children}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

/** Spells out the total so nobody adds themselves twice. */
function FamilyTotal({ value }: { value: string }) {
  const others = /^\d+$/.test(value.trim()) ? Number(value.trim()) : 0;
  if (others > MAX_FAMILY) return null;
  const total = 1 + others;
  return (
    <View style={styles.familyTotal}>
      <Text style={styles.familyTotalText}>
        {others === 0 ? "Just you: " : `You + ${others} family = `}
        <Text style={styles.familyTotalStrong}>
          {total} {total === 1 ? "person" : "people"} in total
        </Text>
      </Text>
    </View>
  );
}

function ChoiceField({
  label,
  options,
  value,
  onChange,
  action,
  required,
  error,
}: {
  label: string;
  options: string[];
  value: string | null;
  onChange: (value: string | null) => void;
  action?: React.ReactNode;
  required?: boolean;
  error?: string;
}) {
  // An empty list is hidden, except from admins, who can add to it.
  if (options.length === 0 && !action) return null;
  return (
    <Field label={label} action={action} required={required} error={error}>
      <Chips options={options} selected={value ? [value] : []} onToggle={(o) => onChange(value === o ? null : o)} />
    </Field>
  );
}

function Chips({ options, selected, onToggle }: { options: string[]; selected: string[]; onToggle: (o: string) => void }) {
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const on = selected.includes(o);
        return (
          <Pressable
            key={o}
            onPress={() => onToggle(o)}
            style={[styles.chip, on && styles.chipOn]}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
          >
            <Text style={[styles.chipText, on && styles.chipTextOn]}>{o}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function QuestionField({
  question: q,
  value,
  onChange,
  error,
  action,
}: {
  question: FormQuestion;
  value: AnswerValue;
  onChange: (v: AnswerValue) => void;
  error?: string;
  action?: React.ReactNode;
}) {
  const options = q.options ?? [];
  let control: React.ReactNode;
  switch (q.type) {
    case "long_text":
      control = <Input value={(value as string) ?? ""} onChangeText={onChange} multiline />;
      break;
    case "number":
      control = <Input value={value == null ? "" : String(value)} onChangeText={onChange} keyboardType="decimal-pad" />;
      break;
    case "date":
      control = <Input value={(value as string) ?? ""} onChangeText={onChange} placeholder="YYYY-MM-DD" autoCapitalize="none" />;
      break;
    case "single_choice":
    case "dropdown":
      control = <Chips options={options} selected={value ? [String(value)] : []} onToggle={(o) => onChange(value === o ? null : o)} />;
      break;
    case "multi_choice": {
      const list = Array.isArray(value) ? value : [];
      control = (
        <Chips
          options={options}
          selected={list}
          onToggle={(o) => onChange(list.includes(o) ? list.filter((x) => x !== o) : [...list, o])}
        />
      );
      break;
    }
    case "rating":
      control = (
        <View style={styles.rating}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable
              key={n}
              onPress={() => onChange(value === n ? null : n)}
              accessibilityRole="button"
              accessibilityLabel={`${n} out of 5`}
              style={styles.star5}
            >
              <Text style={[styles.starText, typeof value === "number" && n <= value && styles.starOn]}>★</Text>
            </Pressable>
          ))}
        </View>
      );
      break;
    default:
      control = <Input value={(value as string) ?? ""} onChangeText={onChange} />;
  }
  return (
    <Field label={q.label} required={q.required} error={error} action={action}>
      {control}
    </Field>
  );
}

function Done({ form, result }: { form: PublicForm; result: SubmitFormResult }) {
  if (form.kind === "feedback") {
    return <Message title="Thank you!" body="Your feedback has been recorded. Hare Krishna!" />;
  }
  if (result.result === "duplicate") {
    // Don't show the existing pass here: anyone could type someone else's
    // email. The pass goes only to the email already on file (Phase 4).
    return (
      <Message
        title="You’re already registered"
        body="This email or roll number has already registered for this form. Your entry pass will be sent again to the email you registered with."
        footer={form.event?.name}
      />
    );
  }
  return (
    <KeyboardAwareScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.page}>
        <View style={[styles.card, styles.doneCard]}>
          <Text style={styles.title}>Hare Krishna, {result.name}!</Text>
          <Text style={styles.description}>You’re registered{form.event ? ` for ${form.event.name}` : ""}.</Text>
          {result.code ? (
            <>
              <View style={styles.pass}>
                <QrCode value={`SSF:REG:${result.code}`} size={220} />
              </View>
              <Text style={styles.code}>Pass code: {result.code}</Text>
              <Text style={styles.hint}>
                Show this QR at the entrance. Take a screenshot now — it will also be emailed to you.
              </Text>
            </>
          ) : null}
        </View>
      </View>
    </KeyboardAwareScrollView>
  );
}

function Message({ title, body, footer }: { title: string; body?: string; footer?: string }) {
  return (
    <View style={[styles.screen, styles.center]}>
      <View style={[styles.card, styles.page, { alignItems: "center" }]}>
        <Text style={[styles.title, { textAlign: "center" }]}>{title}</Text>
        {body ? <Text style={[styles.description, { textAlign: "center" }]}>{body}</Text> : null}
        {footer ? <Text style={styles.eventLine}>{footer}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { alignItems: "center", justifyContent: "center", padding: spacing.lg },
  content: { padding: spacing.lg, alignItems: "center", paddingBottom: spacing.huge },
  page: { width: "100%", maxWidth: 640, gap: spacing.md },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.lg,
    gap: spacing.md,
  },
  headerCard: { borderTopWidth: 6, borderTopColor: colors.saffron[500], gap: spacing.xs },
  doneCard: { alignItems: "center", gap: spacing.sm },
  title: { ...typography.h2, color: colors.text },
  eventLine: { ...typography.bodyMedium, color: colors.saffron[700] },
  description: { ...typography.body, color: colors.neutral[700] },
  deadline: { ...typography.caption, color: colors.neutral[600] },
  requiredNote: { ...typography.caption, color: colors.semantic.danger, marginTop: spacing.xs },
  field: { gap: spacing.xs },
  label: { ...typography.bodyMedium, color: colors.text },
  labelRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  labelText: { flexShrink: 1 },
  star: { color: colors.semantic.danger },
  hint: { ...typography.caption, color: colors.neutral[600] },
  error: { ...typography.caption, color: colors.semantic.danger },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.neutral[300],
    backgroundColor: colors.neutral[0],
  },
  chipOn: { backgroundColor: colors.saffron[500], borderColor: colors.saffron[500] },
  chipText: { ...typography.body, color: colors.neutral[700] },
  chipTextOn: { color: colors.neutral[0] },
  rating: { flexDirection: "row", gap: spacing.xs },
  star5: { padding: 2 },
  starText: { fontSize: 34, color: colors.neutral[300] },
  starOn: { color: "#F5B301" },
  familyTotal: {
    marginTop: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.saffron[50],
  },
  familyTotalText: { ...typography.body, color: colors.neutral[700] },
  familyTotalStrong: { fontFamily: fontFamily.bold, color: colors.text },
  honeypot: { position: "absolute", left: -10000, width: 1, height: 1, opacity: 0 },
  submitError: { ...typography.body, color: colors.semantic.danger, textAlign: "center" },
  submit: {
    backgroundColor: colors.saffron[500],
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  submitText: { ...typography.bodyMedium, color: colors.neutral[0], fontSize: 17 },
  footer: { ...typography.caption, color: colors.neutral[500], textAlign: "center", marginTop: spacing.sm },
  pass: { padding: spacing.sm, backgroundColor: colors.neutral[0], borderRadius: radii.md, marginTop: spacing.sm },
  code: { ...typography.bodyMedium, color: colors.text, letterSpacing: 1 },
});
