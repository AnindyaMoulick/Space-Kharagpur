import { useState } from "react";
import { Alert, Text } from "react-native";
import { useFormListSettings, useSaveFormList, type FormListSettings, useCan } from "@space-kharagpur/api";
import { colors, spacing, typography } from "@space-kharagpur/ui";
import { KeyboardAwareScrollView } from "../../../components/keyboard";
import { Button, Centered, Hint, Input, Label, formStyles } from "../../../components/forms/ui";

const LISTS: readonly { key: keyof FormListSettings; label: string; hint: string }[] = [
  { key: "halls", label: "Halls", hint: "e.g. MMM, ABV, LBS" },
  { key: "years", label: "Academic years", hint: "e.g. 1, 2, 3, 4, 5" },
  { key: "positions", label: "Positions", hint: "Student, Faculty, Staff…" },
  { key: "categories", label: "Participant categories", hint: "UNALLOCATED, SPACE, PURI…" },
];

/**
 * The dropdown choices every registration form shows for Hall, Year,
 * Position and Category. One list for all forms, so filters and counts
 * always line up across events.
 */
export default function FormListsScreen() {
  const canManage = useCan().can("manage_events");
  const settings = useFormListSettings();

  if (!canManage) return <Centered>You don’t have permission to edit these lists.</Centered>;
  if (!settings.data) return <Centered>Loading…</Centered>;
  return <ListsEditor initial={settings.data} />;
}

function ListsEditor({ initial }: { initial: FormListSettings }) {
  const save = useSaveFormList();
  const [drafts, setDrafts] = useState<Record<keyof FormListSettings, string>>(() => ({
    halls: initial.halls.join("\n"),
    years: initial.years.join("\n"),
    positions: initial.positions.join("\n"),
    categories: initial.categories.join("\n"),
  }));

  const handleSave = async () => {
    try {
      for (const { key } of LISTS) {
        const values = [...new Set(drafts[key].split("\n").map((v) => v.trim()).filter(Boolean))];
        await save.mutateAsync({ key, values });
      }
      Alert.alert("Saved", "New and edited forms use these lists right away.");
    } catch (error) {
      Alert.alert("Couldn't save", error instanceof Error ? error.message : "Please try again.");
    }
  };

  return (
    <KeyboardAwareScrollView style={formStyles.screen} contentContainerStyle={formStyles.content}>
      <Text style={{ ...typography.body, color: colors.neutral[600], marginBottom: spacing.sm }}>
        One item per line. These are the choices on every registration form.
      </Text>
      {LISTS.map(({ key, label, hint }) => (
        <ListField
          key={key}
          label={label}
          hint={hint}
          value={drafts[key]}
          onChange={(text) => setDrafts((d) => ({ ...d, [key]: text }))}
        />
      ))}
      <Button title={save.isPending ? "Saving…" : "Save lists"} onPress={handleSave} disabled={save.isPending} />
    </KeyboardAwareScrollView>
  );
}

function ListField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (text: string) => void;
}) {
  return (
    <>
      <Label>{label}</Label>
      <Input value={value} onChangeText={onChange} multiline autoCapitalize="none" autoCorrect={false} />
      <Hint>{hint}</Hint>
    </>
  );
}
