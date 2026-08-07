import { useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { useClasses, useCreateClass, useProfile } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";

/**
 * Accepts a full YouTube URL (watch/shorts/youtu.be/embed) or a bare
 * 11-char video ID, and returns just the ID. Returns null if nothing
 * recognizable was found.
 */
function extractYoutubeId(input: string): string | null {
  const trimmed = input.trim();
  const urlMatch =
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/.exec(trimmed);
  if (urlMatch) return urlMatch[1] ?? null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  return null;
}

export default function CreateClassScreen() {
  const { isAdmin } = useProfile();
  const { data: classes } = useClasses();
  const createClass = useCreateClass();

  const [title, setTitle] = useState("");
  const [tag, setTag] = useState("");
  const [videoInput, setVideoInput] = useState("");

  const existingTags = useMemo(() => {
    const unique = new Set<string>();
    for (const item of classes ?? []) {
      if (item.tag) unique.add(item.tag);
    }
    return Array.from(unique);
  }, [classes]);

  if (!isAdmin) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>Only admins can add a class.</Text>
      </View>
    );
  }

  const canSubmit = title.trim().length > 0 && extractYoutubeId(videoInput) !== null;
  const isNewSection = tag.trim().length > 0 && !existingTags.includes(tag.trim());

  const handleSubmit = () => {
    const youtubeId = extractYoutubeId(videoInput);
    if (!youtubeId) {
      Alert.alert("Invalid video link", "Paste a YouTube video link (or its ID) to continue.");
      return;
    }

    createClass.mutate(
      { title: title.trim(), tag: tag.trim() || null, youtube_id: youtubeId },
      {
        onSuccess: () => router.back(),
        onError: (error) => {
          Alert.alert("Couldn't save", error instanceof Error ? error.message : "Please try again.");
        },
      },
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.label}>Title</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. Bhagavad Gita 2.13"
        placeholderTextColor={colors.neutral[400]}
        value={title}
        onChangeText={setTitle}
      />

      <Text style={styles.label}>YouTube link</Text>
      <TextInput
        style={styles.input}
        placeholder="Paste a YouTube video link"
        placeholderTextColor={colors.neutral[400]}
        value={videoInput}
        onChangeText={setVideoInput}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {videoInput.trim().length > 0 && !extractYoutubeId(videoInput) ? (
        <Text style={styles.errorHint}>Doesn't look like a YouTube link or video ID.</Text>
      ) : null}

      <Text style={styles.label}>Section (optional)</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. Bhagavad Gita, Sadhana, Srimad Bhagavatam"
        placeholderTextColor={colors.neutral[400]}
        value={tag}
        onChangeText={setTag}
      />
      <Text style={styles.hint}>
        This becomes a filter tab everyone can browse by. Leave blank to leave this class unsectioned, or
        type a new name to start a new section.
      </Text>
      {existingTags.length > 0 ? (
        <View style={styles.tagPicker}>
          {existingTags.map((existing) => (
            <Pressable
              key={existing}
              onPress={() => setTag(existing)}
              style={[styles.tagChip, tag.trim() === existing && styles.tagChipActive]}
            >
              <Text style={[styles.tagChipText, tag.trim() === existing && styles.tagChipTextActive]}>
                {existing}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {isNewSection ? (
        <Text style={styles.newSectionHint}>"{tag.trim()}" is a new section — it'll appear as a new tab.</Text>
      ) : null}

      <Pressable
        style={({ pressed }) => [
          styles.submitButton,
          (pressed || !canSubmit) && styles.submitButtonDisabled,
        ]}
        onPress={handleSubmit}
        disabled={!canSubmit || createClass.isPending}
      >
        <Text style={styles.submitButtonText}>{createClass.isPending ? "Saving…" : "Add class"}</Text>
      </Pressable>
    </ScrollView>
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
  errorHint: {
    ...typography.caption,
    color: colors.semantic.danger,
    marginTop: spacing.xs,
  },
  newSectionHint: {
    ...typography.caption,
    color: colors.saffron[600],
    marginTop: spacing.sm,
  },
  tagPicker: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.sm,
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
