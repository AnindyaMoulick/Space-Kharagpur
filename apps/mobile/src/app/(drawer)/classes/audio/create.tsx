import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "../../../../components/keyboard";
import { router, useLocalSearchParams } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import { useAudioFolders, useCreateAudioTrack, useCan } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";

const UNGROUPED = "__ungrouped__";

/**
 * Optionally arrives with ?folderId=… when opened from inside a folder
 * (see audio/[folderId].tsx's "+ Add audio" link) — that just pre-selects
 * the folder chip below, it's not a separate flow.
 */
export default function CreateAudioTrackScreen() {
  const canManage = useCan().can("manage_classes");
  const { folderId: presetFolderId } = useLocalSearchParams<{ folderId?: string }>();
  const { data: folders } = useAudioFolders();
  const createTrack = useCreateAudioTrack();

  const [title, setTitle] = useState("");
  const [folderId, setFolderId] = useState<string>(presetFolderId ?? UNGROUPED);
  const [file, setFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [isPicking, setIsPicking] = useState(false);

  if (!canManage) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>You don’t have permission to add audio.</Text>
      </View>
    );
  }

  const handlePickFile = async () => {
    setIsPicking(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: "audio/*" });
      if (!result.canceled && result.assets[0]) {
        setFile(result.assets[0]);
        if (!title.trim()) {
          // Strip the extension for a friendlier default title — still editable.
          setTitle(result.assets[0].name.replace(/\.[^/.]+$/, ""));
        }
      }
    } finally {
      setIsPicking(false);
    }
  };

  const canSubmit = title.trim().length > 0 && file !== null;

  const handleSubmit = async () => {
    if (!file) return;
    try {
      const response = await fetch(file.uri);
      const blob = await response.blob();
      createTrack.mutate(
        {
          title: title.trim(),
          folderId: folderId === UNGROUPED ? null : folderId,
          file: blob,
          contentType: file.mimeType ?? "audio/mpeg",
          fileName: file.name,
        },
        {
          onSuccess: () => router.back(),
          onError: (error) => {
            Alert.alert("Couldn't save", error instanceof Error ? error.message : "Please try again.");
          },
        },
      );
    } catch (error) {
      Alert.alert("Couldn't read file", error instanceof Error ? error.message : "Please try again.");
    }
  };

  return (
    <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.label}>Audio file</Text>
      <Pressable style={styles.filePicker} onPress={handlePickFile} disabled={isPicking}>
        <Text style={styles.filePickerText}>
          {isPicking ? "Opening picker…" : file ? file.name : "Choose an audio file"}
        </Text>
      </Pressable>

      <Text style={styles.label}>Title</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. Nectar of Devotion — Ch 3"
        placeholderTextColor={colors.neutral[400]}
        value={title}
        onChangeText={setTitle}
      />

      <Text style={styles.label}>Folder (optional)</Text>
      <View style={styles.tagPicker}>
        <Pressable
          onPress={() => setFolderId(UNGROUPED)}
          style={[styles.tagChip, folderId === UNGROUPED && styles.tagChipActive]}
        >
          <Text style={[styles.tagChipText, folderId === UNGROUPED && styles.tagChipTextActive]}>
            Ungrouped
          </Text>
        </Pressable>
        {(folders ?? []).map((folder) => (
          <Pressable
            key={folder.id}
            onPress={() => setFolderId(folder.id)}
            style={[styles.tagChip, folderId === folder.id && styles.tagChipActive]}
          >
            <Text style={[styles.tagChipText, folderId === folder.id && styles.tagChipTextActive]}>
              {folder.name}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.hint}>
        Leave on "Ungrouped" to skip folders entirely, or pick one to file this audio inside it.
      </Text>

      <Pressable
        style={({ pressed }) => [
          styles.submitButton,
          (pressed || !canSubmit) && styles.submitButtonDisabled,
        ]}
        onPress={handleSubmit}
        disabled={!canSubmit || createTrack.isPending}
      >
        <Text style={styles.submitButtonText}>
          {createTrack.isPending ? "Uploading…" : "Add audio"}
        </Text>
      </Pressable>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.sm,
    paddingBottom: spacing.huge,
  },
  label: {
    ...typography.label,
    color: colors.neutral[600],
    marginTop: spacing.lg,
    marginBottom: spacing.xs,
  },
  filePicker: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    borderStyle: "dashed",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.lg,
    alignItems: "center",
    backgroundColor: colors.card,
  },
  filePickerText: {
    ...typography.body,
    color: colors.neutral[600],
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
  hint: {
    ...typography.caption,
    color: colors.neutral[500],
    marginTop: spacing.xs,
  },
  tagPicker: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  tagChip: {
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.neutral[100],
  },
  tagChipActive: {
    backgroundColor: colors.saffron[500],
  },
  tagChipText: {
    ...typography.label,
    color: colors.neutral[600],
  },
  tagChipTextActive: {
    color: colors.neutral[0],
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
