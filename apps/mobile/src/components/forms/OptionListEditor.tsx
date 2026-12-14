import { useState } from "react";
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";

/**
 * The admin-only "+" next to a form dropdown, and the small pop-up it opens:
 * add a new option, rename or delete existing ones, then Save. The caller
 * stores the list; every phone picks it up through live updates.
 */
export function AddOptionButton({
  label,
  options,
  onSave,
}: {
  label: string;
  options: string[];
  onSave: (options: string[]) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={`Add or edit ${label} options`}
        style={({ pressed }) => [styles.plus, pressed && { opacity: 0.7 }]}
      >
        <Text style={styles.plusText}>+</Text>
      </Pressable>
      {open ? <OptionListModal label={label} options={options} onSave={onSave} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function OptionListModal({
  label,
  options,
  onSave,
  onClose,
}: {
  label: string;
  options: string[];
  onSave: (options: string[]) => Promise<void>;
  onClose: () => void;
}) {
  const [items, setItems] = useState(options);
  const [newOption, setNewOption] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    const values = [...new Set([...items, newOption].map((v) => v.trim()).filter(Boolean))];
    setSaving(true);
    try {
      await onSave(values);
      onClose();
    } catch (error) {
      Alert.alert("Couldn't save", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <Text style={styles.title}>{label} options</Text>

          <Text style={styles.label}>New option</Text>
          <TextInput
            value={newOption}
            onChangeText={setNewOption}
            placeholder="Type a new option"
            placeholderTextColor={colors.neutral[400]}
            style={styles.input}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={handleSave}
          />

          {items.length > 0 ? <Text style={styles.label}>Existing options</Text> : null}
          <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
            {items.map((item, index) => (
              <View key={index} style={styles.row}>
                <TextInput
                  value={item}
                  onChangeText={(text) => setItems((cur) => cur.map((v, i) => (i === index ? text : v)))}
                  style={[styles.input, styles.rowInput]}
                  accessibilityLabel={`Edit option ${item}`}
                />
                <Pressable
                  onPress={() => setItems((cur) => cur.filter((_, i) => i !== index))}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete option ${item}`}
                >
                  <Text style={styles.delete}>Delete</Text>
                </Pressable>
              </View>
            ))}
          </ScrollView>

          <View style={styles.actions}>
            <Pressable onPress={onClose} style={[styles.button, styles.cancel]} accessibilityRole="button">
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleSave}
              disabled={saving}
              style={[styles.button, styles.save, saving && { opacity: 0.7 }]}
              accessibilityRole="button"
            >
              <Text style={styles.saveText}>{saving ? "Saving…" : "Save"}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  plus: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.saffron[500],
    alignItems: "center",
    justifyContent: "center",
  },
  plusText: { color: colors.neutral[0], fontSize: 18, lineHeight: 20, fontWeight: "700" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", padding: spacing.lg },
  sheet: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    maxHeight: "85%",
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
  },
  title: { ...typography.h3, color: colors.text },
  label: { ...typography.caption, color: colors.neutral[600], marginTop: spacing.xs },
  input: {
    ...typography.body,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.neutral[0],
  },
  list: { maxHeight: 260 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.xs },
  rowInput: { flex: 1 },
  delete: { ...typography.caption, color: colors.semantic.danger, fontWeight: "600" },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.sm, marginTop: spacing.sm },
  button: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radii.md },
  cancel: { backgroundColor: colors.neutral[100] },
  cancelText: { ...typography.bodyMedium, color: colors.neutral[700] },
  save: { backgroundColor: colors.saffron[500] },
  saveText: { ...typography.bodyMedium, color: colors.neutral[0] },
});
