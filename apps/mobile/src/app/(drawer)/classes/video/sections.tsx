import { useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "../../../../components/keyboard";
import {
  CLASS_CATEGORIES,
  classCategoryLabel,
  useClassSectionOverview,
  useClassSections,
  useCreateClassSection,
  useDeleteClassSection,
  useProfile,
  useUpdateClassSection,
  type ClassSection,
  useCan,
} from "@space-kharagpur/api";
import { radii, spacing, videoColors, videoTypography } from "@space-kharagpur/ui";
import { confirmDestructive } from "../../../../utils/confirm";

/**
 * Admin section manager for the Video tab: create, rename, re-file,
 * reorder and delete the sections videos are grouped into.
 *
 * The YouTube playlist field is the mapping that makes a section fill
 * itself — the sync-youtube function walks every section that carries one
 * and files that playlist's videos into it, which is how channel uploads
 * reach the right place without anyone pasting a link. Leave it empty for a
 * section curated by hand.
 *
 * Admin-only: every class_sections write policy is is_admin().
 */
export default function ManageSectionsScreen() {
  const { isLoading: isProfileLoadingRaw } = useProfile();
  const access = useCan();
  const canManage = access.can("manage_classes");
  const isProfileLoading = isProfileLoadingRaw || access.isLoading;
  const { data: sections, isLoading } = useClassSections();
  const { data: overview } = useClassSectionOverview();
  const createSection = useCreateClassSection();
  const updateSection = useUpdateClassSection();
  const deleteSection = useDeleteClassSection();

  // null = the "add" form; a section = editing that one.
  const [editing, setEditing] = useState<ClassSection | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>(CLASS_CATEGORIES[0].key);
  const [playlistId, setPlaylistId] = useState("");

  const videoCounts = useMemo(() => {
    const counts = new Map<string | null, number>();
    for (const row of overview ?? []) counts.set(row.section_id, Number(row.video_count));
    return counts;
  }, [overview]);

  const byCategory = useMemo(() => {
    const grouped = new Map<string, ClassSection[]>();
    for (const section of sections ?? []) {
      const list = grouped.get(section.category) ?? [];
      list.push(section);
      grouped.set(section.category, list);
    }
    return grouped;
  }, [sections]);

  const categories = useMemo(() => {
    const known = CLASS_CATEGORIES.map((item) => item.key as string);
    const extra = Array.from(new Set((sections ?? []).map((section) => section.category))).filter(
      (key) => !known.includes(key),
    );
    return [...known, ...extra];
  }, [sections]);

  if (!isProfileLoading && !canManage) {
    return (
      <View style={styles.centered}>
        <Text style={styles.emptyNote}>You don’t have permission to manage sections.</Text>
      </View>
    );
  }

  const resetForm = () => {
    setEditing(null);
    setName("");
    setCategory(CLASS_CATEGORIES[0].key);
    setPlaylistId("");
  };

  const startEditing = (section: ClassSection) => {
    setEditing(section);
    setName(section.name);
    setCategory(section.category);
    setPlaylistId(section.youtube_playlist_id ?? "");
  };

  const handleSave = async () => {
    const trimmedName = name.trim();
    if (trimmedName.length === 0) return;
    // Accepts the id on its own or a full playlist URL, since that's what
    // copying from YouTube actually gives you.
    const listMatch = /[?&]list=([a-zA-Z0-9_-]+)/.exec(playlistId.trim());
    const resolvedPlaylist = listMatch ? listMatch[1] : playlistId.trim() || null;

    try {
      if (editing) {
        await updateSection.mutateAsync({
          id: editing.id,
          name: trimmedName,
          category,
          youtube_playlist_id: resolvedPlaylist,
        });
      } else {
        await createSection.mutateAsync({
          name: trimmedName,
          category,
          // New sections go to the end of their category.
          position: (byCategory.get(category)?.length ?? 0) + 1,
          youtube_playlist_id: resolvedPlaylist,
        });
      }
      resetForm();
    } catch (error) {
      Alert.alert("Couldn't save", error instanceof Error ? error.message : "Please try again.");
    }
  };

  const handleDelete = async (section: ClassSection) => {
    const count = videoCounts.get(section.id) ?? 0;
    const confirmed = await confirmDestructive(
      "Delete this section?",
      count > 0
        ? `"${section.name}" will be removed. Its ${count} video${count === 1 ? "" : "s"} aren't deleted — they move to "Unsorted".`
        : `"${section.name}" will be removed.`,
    );
    if (!confirmed) return;
    deleteSection.mutate(section.id, {
      onError: (error) => {
        Alert.alert("Couldn't delete", error instanceof Error ? error.message : "Please try again.");
      },
    });
    if (editing?.id === section.id) resetForm();
  };

  /** Swaps a section's position with its neighbour's, moving it one place within its category. */
  const move = async (section: ClassSection, direction: -1 | 1) => {
    const siblings = byCategory.get(section.category) ?? [];
    const index = siblings.findIndex((item) => item.id === section.id);
    const neighbour = siblings[index + direction];
    if (!neighbour) return;
    try {
      // Positions can start out equal (everything defaults to 0), so the
      // list index — the order actually on screen — is what's written back,
      // not the stored values.
      await updateSection.mutateAsync({ id: section.id, position: index + direction });
      await updateSection.mutateAsync({ id: neighbour.id, position: index });
    } catch (error) {
      Alert.alert("Couldn't reorder", error instanceof Error ? error.message : "Please try again.");
    }
  };

  const isSaving = createSection.isPending || updateSection.isPending;

  return (
    <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.formCard}>
        <Text style={styles.formTitle}>{editing ? "Edit section" : "New section"}</Text>

        <Text style={styles.label}>Section name</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Chapter 1"
          placeholderTextColor={videoColors.inkFaint}
          value={name}
          onChangeText={setName}
        />

        <Text style={styles.label}>Category</Text>
        <View style={styles.chipRow}>
          {categories.map((key) => (
            <Pressable
              key={key}
              onPress={() => setCategory(key)}
              style={[styles.chip, key === category && styles.chipActive]}
            >
              <Text style={[styles.chipText, key === category && styles.chipTextActive]}>
                {classCategoryLabel(key)}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>YouTube playlist (optional)</Text>
        <Text style={styles.hint}>
          Paste a playlist link or its ID to have videos from that playlist appear in this section
          automatically. Leave empty to add videos by hand.
        </Text>
        <TextInput
          style={styles.input}
          placeholder="PL… or a playlist link"
          placeholderTextColor={videoColors.inkFaint}
          value={playlistId}
          onChangeText={setPlaylistId}
          autoCapitalize="none"
          autoCorrect={false}
        />

        <View style={styles.formActions}>
          {editing ? (
            <Pressable style={styles.secondaryButton} onPress={resetForm}>
              <Text style={styles.secondaryButtonText}>Cancel</Text>
            </Pressable>
          ) : null}
          <Pressable
            style={({ pressed }) => [
              styles.submitButton,
              (pressed || name.trim().length === 0 || isSaving) && styles.submitButtonDisabled,
            ]}
            onPress={handleSave}
            disabled={name.trim().length === 0 || isSaving}
          >
            <Text style={styles.submitButtonText}>
              {isSaving ? "Saving…" : editing ? "Save changes" : "Create section"}
            </Text>
          </Pressable>
        </View>
      </View>

      {isLoading ? <Text style={styles.emptyNote}>Loading sections…</Text> : null}

      {categories.map((key) => {
        const list = byCategory.get(key) ?? [];
        return (
          <View key={key} style={styles.categoryBlock}>
            <Text style={styles.categoryTitle}>{classCategoryLabel(key)}</Text>
            {list.length === 0 ? (
              <Text style={styles.emptyNote}>No sections yet.</Text>
            ) : (
              list.map((section, index) => {
                const count = videoCounts.get(section.id) ?? 0;
                return (
                  <View key={section.id} style={styles.row}>
                    <View style={styles.rowBody}>
                      <Text style={styles.rowTitle}>{section.name}</Text>
                      <Text style={styles.rowSubtitle}>
                        {count} video{count === 1 ? "" : "s"}
                        {section.youtube_playlist_id ? ` · playlist ${section.youtube_playlist_id}` : ""}
                      </Text>
                    </View>
                    <View style={styles.rowActions}>
                      <Pressable
                        style={styles.iconButton}
                        onPress={() => move(section, -1)}
                        disabled={index === 0}
                        accessibilityLabel={`Move ${section.name} up`}
                      >
                        <Text style={[styles.iconButtonText, index === 0 && styles.iconButtonTextMuted]}>
                          ↑
                        </Text>
                      </Pressable>
                      <Pressable
                        style={styles.iconButton}
                        onPress={() => move(section, 1)}
                        disabled={index === list.length - 1}
                        accessibilityLabel={`Move ${section.name} down`}
                      >
                        <Text
                          style={[
                            styles.iconButtonText,
                            index === list.length - 1 && styles.iconButtonTextMuted,
                          ]}
                        >
                          ↓
                        </Text>
                      </Pressable>
                      <Pressable style={styles.iconButton} onPress={() => startEditing(section)}>
                        <Text style={styles.iconButtonText}>Edit</Text>
                      </Pressable>
                      <Pressable
                        style={styles.deleteButton}
                        onPress={() => handleDelete(section)}
                        disabled={deleteSection.isPending}
                      >
                        <Text style={styles.deleteButtonText}>
                          {deleteSection.isPending && deleteSection.variables === section.id
                            ? "Deleting…"
                            : "Delete"}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        );
      })}
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: videoColors.bg,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    backgroundColor: videoColors.bg,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.huge,
  },
  formCard: {
    backgroundColor: videoColors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: videoColors.hairline,
    padding: spacing.md,
    marginBottom: spacing.xl,
  },
  formTitle: {
    ...videoTypography.title,
    color: videoColors.ink,
  },
  label: {
    ...videoTypography.label,
    color: videoColors.inkMute,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  hint: {
    ...videoTypography.body,
    color: videoColors.inkMute,
    marginBottom: spacing.sm,
  },
  input: {
    ...videoTypography.body,
    color: videoColors.ink,
    backgroundColor: videoColors.surface2,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: videoColors.hairline,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  chip: {
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 36,
    justifyContent: "center",
    backgroundColor: videoColors.surface2,
    borderWidth: 1,
    borderColor: videoColors.hairline,
  },
  chipActive: {
    backgroundColor: videoColors.accent,
    borderColor: videoColors.accent,
  },
  chipText: {
    ...videoTypography.label,
    color: videoColors.inkMute,
  },
  chipTextActive: {
    color: videoColors.onAccent,
  },
  formActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  submitButton: {
    backgroundColor: videoColors.accent,
    borderRadius: radii.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    minHeight: 44,
    justifyContent: "center",
  },
  submitButtonDisabled: {
    backgroundColor: videoColors.surface2,
  },
  submitButtonText: {
    ...videoTypography.label,
    color: videoColors.onAccent,
  },
  secondaryButton: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: videoColors.hairline,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    minHeight: 44,
    justifyContent: "center",
  },
  secondaryButtonText: {
    ...videoTypography.label,
    color: videoColors.inkMute,
  },
  categoryBlock: {
    marginBottom: spacing.lg,
  },
  categoryTitle: {
    ...videoTypography.eyebrow,
    color: videoColors.inkMute,
    textTransform: "uppercase",
    marginBottom: spacing.sm,
  },
  emptyNote: {
    ...videoTypography.body,
    color: videoColors.inkMute,
    marginBottom: spacing.sm,
  },
  row: {
    backgroundColor: videoColors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: videoColors.hairline,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  rowBody: {
    marginBottom: spacing.sm,
  },
  rowTitle: {
    ...videoTypography.title,
    color: videoColors.ink,
  },
  rowSubtitle: {
    ...videoTypography.meta,
    color: videoColors.inkMute,
    marginTop: spacing.xs,
  },
  rowActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  iconButton: {
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: videoColors.hairline,
    backgroundColor: videoColors.surface2,
    paddingHorizontal: spacing.md,
    minWidth: 44,
    minHeight: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  iconButtonText: {
    ...videoTypography.label,
    color: videoColors.inkMute,
  },
  iconButtonTextMuted: {
    color: videoColors.inkFaint,
  },
  deleteButton: {
    // Tinted from videoColors.danger.
    backgroundColor: "rgba(181,52,31,0.06)",
    borderWidth: 1,
    borderColor: "rgba(181,52,31,0.3)",
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    minHeight: 36,
    justifyContent: "center",
  },
  deleteButtonText: {
    ...videoTypography.label,
    color: videoColors.danger,
  },
});
