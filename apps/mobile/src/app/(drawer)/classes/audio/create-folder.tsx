import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { useCreateAudioFolder, useCan } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";

export default function CreateAudioFolderScreen() {
  const canManage = useCan().can("manage_classes");
  const createFolder = useCreateAudioFolder();
  const [name, setName] = useState("");

  if (!canManage) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>You don’t have permission to create a folder.</Text>
      </View>
    );
  }

  const canSubmit = name.trim().length > 0;

  const handleSubmit = () => {
    createFolder.mutate(name.trim(), {
      onSuccess: () => router.back(),
      onError: (error) => {
        Alert.alert("Couldn't save", error instanceof Error ? error.message : "Please try again.");
      },
    });
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Folder name</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. Sunday Feast Lectures"
        placeholderTextColor={colors.neutral[400]}
        value={name}
        onChangeText={setName}
        autoFocus
      />
      <Pressable
        style={({ pressed }) => [
          styles.submitButton,
          (pressed || !canSubmit) && styles.submitButtonDisabled,
        ]}
        onPress={handleSubmit}
        disabled={!canSubmit || createFolder.isPending}
      >
        <Text style={styles.submitButtonText}>{createFolder.isPending ? "Saving…" : "Create folder"}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  label: {
    ...typography.label,
    color: colors.neutral[600],
    marginBottom: spacing.xs,
  },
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
  submitButton: {
    marginTop: spacing.xxl,
    backgroundColor: colors.saffron[500],
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  submitButtonDisabled: {
    backgroundColor: colors.neutral[300],
  },
  submitButtonText: {
    ...typography.bodyMedium,
    color: colors.card,
  },
});
