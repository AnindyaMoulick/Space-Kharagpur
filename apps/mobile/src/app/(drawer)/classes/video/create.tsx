import { useEffect, useMemo, useState } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "../../../../components/keyboard";
import { Stack, router, useLocalSearchParams } from "expo-router";
import {
  CLASS_CATEGORIES,
  classCategoryLabel,
  extractYoutubeId,
  useClass,
  useClassSections,
  useCreateClass,
  useCreateClassSection,
  useProfile,
  useUpdateClass,
  resolveChapters,
  youtubeThumbnailUrl,
  type Chapter,
  useCan,
} from "@space-kharagpur/api";
import { radii, spacing, videoColors, videoTypography } from "@space-kharagpur/ui";
import { formatDuration, parseTimecode } from "../../../../utils/videoFormat";

// Sentinel chips, not section ids — a real section id is a uuid, so these
// can never collide with one.
const NO_SECTION = "__none__";
const NEW_SECTION = "__new__";

/**
 * Add or edit one video class — the manual half of the Video section, which
 * sits alongside the YouTube channel sync. The sync fills playlist-mapped
 * sections on its own; this is for putting one specific video in one
 * specific section deliberately.
 *
 * Reached with no parameters to add, or ?classId=… to edit — including
 * editing a synced video, which is how a channel upload that arrived
 * unsorted gets filed into a section.
 *
 * Admin-only, matching the classes_insert / classes_update policies. The
 * form asks in the order the decision is made: category, section, title,
 * link.
 *
 * The YouTube link is never downloaded — only its 11-character video id is
 * stored, and playback happens through YouTube's own embed player
 * (components/YoutubePlayer).
 */
export default function CreateClassScreen() {
  const { classId } = useLocalSearchParams<{ classId?: string }>();
  const isEditing = Boolean(classId);
  const { devotee, isLoading: isProfileLoadingRaw } = useProfile();
  const access = useCan();
  const canManage = access.can("manage_classes");
  const isProfileLoading = isProfileLoadingRaw || access.isLoading;
  const { data: sections } = useClassSections();
  const { data: existing } = useClass(classId);
  const createClass = useCreateClass();
  const updateClass = useUpdateClass();
  const createSection = useCreateClassSection();

  const [category, setCategory] = useState<string>(CLASS_CATEGORIES[0].key);
  const [selectedSection, setSelectedSection] = useState<string>(NO_SECTION);
  const [newSection, setNewSection] = useState("");
  const [title, setTitle] = useState("");
  const [videoInput, setVideoInput] = useState("");
  /**
   * Chapters as typed, not as stored: the timecode stays a string while it
   * is half-entered ("1:0"), and is only parsed on save. Seeded from
   * whatever the sync parsed, so marking up a video starts from something
   * rather than from nothing.
   */
  const [chapterDrafts, setChapterDrafts] = useState<Array<{ time: string; label: string }>>([]);

  // Editing: seed the form once the row arrives. Keyed on the row's id so a
  // later refetch of the same class can't stomp on what's being typed.
  useEffect(() => {
    if (!existing) return;
    setTitle(existing.title);
    setVideoInput(existing.youtube_id);
    setCategory(existing.category ?? CLASS_CATEGORIES[0].key);
    setSelectedSection(existing.section_id ?? NO_SECTION);
    setChapterDrafts(
      resolveChapters(existing).map((chapter) => ({
        time: formatDuration(chapter.t) ?? "0:00",
        label: chapter.label,
      })),
    );
  }, [existing?.id]);

  // Categories in declared order, plus any a newer build may have added to
  // the database, so editing such a row doesn't silently re-file it.
  const categories = useMemo(() => {
    const known = CLASS_CATEGORIES.map((item) => item.key as string);
    const extra = Array.from(new Set((sections ?? []).map((section) => section.category))).filter(
      (key) => !known.includes(key),
    );
    return [...known, ...extra];
  }, [sections]);

  const categorySections = useMemo(
    () => (sections ?? []).filter((section) => section.category === category),
    [sections, category],
  );

  // Changing category invalidates a section chosen from the previous one.
  useEffect(() => {
    if (selectedSection === NO_SECTION || selectedSection === NEW_SECTION) return;
    if (!categorySections.some((section) => section.id === selectedSection)) {
      setSelectedSection(NO_SECTION);
    }
  }, [categorySections, selectedSection]);

  const youtubeId = extractYoutubeId(videoInput);
  const needsNewSectionName = selectedSection === NEW_SECTION && newSection.trim().length === 0;
  const isSaving = createClass.isPending || updateClass.isPending || createSection.isPending;

  // Half-typed rows block the save rather than being dropped silently — a
  // chapter that vanished on save is worse than a button that waits.
  const chapterRows = chapterDrafts.map((draft) => ({
    t: parseTimecode(draft.time),
    label: draft.label.trim(),
  }));
  const hasIncompleteChapter = chapterRows.some((row) => row.t === null || row.label.length === 0);
  // Empty means "no override" — null, not [] — so clearing every row hands
  // the scrubber back to whatever the sync parsed from the description.
  const chaptersForSave: Chapter[] | null =
    chapterRows.length === 0
      ? null
      : chapterRows
          .map((row) => ({ t: row.t as number, label: row.label }))
          .sort((a, b) => a.t - b.t);

  const canSubmit =
    title.trim().length > 0 &&
    youtubeId !== null &&
    !needsNewSectionName &&
    !hasIncompleteChapter &&
    !isSaving;

  if (!isProfileLoading && !canManage) {
    return (
      <View style={styles.centered}>
        <Stack.Screen options={{ title: isEditing ? "Edit Class" : "New Class" }} />
        <Text style={styles.note}>You don’t have permission to add or edit classes.</Text>
      </View>
    );
  }

  const resolveSectionId = async (): Promise<string | null> => {
    if (selectedSection === NO_SECTION) return null;
    if (selectedSection !== NEW_SECTION) return selectedSection;
    // Created up front rather than as part of the class insert: a section is
    // its own row, and making it first means the class can simply reference
    // it — and it stays there for the next video even if this save fails.
    const created = await createSection.mutateAsync({ name: newSection.trim(), category });
    return created.id;
  };

  const handleSubmit = async () => {
    if (!youtubeId) {
      Alert.alert("Invalid video link", "Paste a YouTube video link (or its ID) to continue.");
      return;
    }
    if (!devotee) {
      Alert.alert("Not signed in", "Your profile is still loading — try again in a moment.");
      return;
    }

    try {
      const sectionId = await resolveSectionId();
      // Category follows the section when there is one, so the two can never
      // disagree about where a video belongs.
      const resolvedCategory = sectionId === null ? null : category;

      if (isEditing && classId) {
        await updateClass.mutateAsync({
          id: classId,
          title: title.trim(),
          category: resolvedCategory,
          section_id: sectionId,
          youtube_id: youtubeId,
          chapters_manual: chaptersForSave,
        });
      } else {
        await createClass.mutateAsync({
          title: title.trim(),
          category: resolvedCategory,
          section_id: sectionId,
          youtube_id: youtubeId,
          chapters_manual: chaptersForSave,
          created_by: devotee.id,
        });
      }
      router.back();
    } catch (error) {
      Alert.alert("Couldn't save", error instanceof Error ? error.message : "Please try again.");
    }
  };

  return (
    <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: isEditing ? "Edit Class" : "New Class" }} />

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

      <Text style={styles.label}>Section</Text>
      <Text style={styles.hint}>
        Where this class is filed inside its category. Pick one, start a new one, or leave it unsectioned —
        it then shows under "Unsorted".
      </Text>
      <View style={styles.chipRow}>
        <Pressable
          onPress={() => setSelectedSection(NO_SECTION)}
          style={[styles.chip, selectedSection === NO_SECTION && styles.chipActive]}
        >
          <Text style={[styles.chipText, selectedSection === NO_SECTION && styles.chipTextActive]}>
            No section
          </Text>
        </Pressable>
        {categorySections.map((section) => (
          <Pressable
            key={section.id}
            onPress={() => setSelectedSection(section.id)}
            style={[styles.chip, selectedSection === section.id && styles.chipActive]}
          >
            <Text style={[styles.chipText, selectedSection === section.id && styles.chipTextActive]}>
              {section.name}
            </Text>
          </Pressable>
        ))}
        <Pressable
          onPress={() => setSelectedSection(NEW_SECTION)}
          style={[styles.chip, selectedSection === NEW_SECTION && styles.chipActive]}
        >
          <Text style={[styles.chipText, selectedSection === NEW_SECTION && styles.chipTextActive]}>
            + New section
          </Text>
        </Pressable>
      </View>

      {selectedSection === NEW_SECTION ? (
        <>
          <TextInput
            style={StyleSheet.flatten([styles.input, styles.newSectionInput])}
            placeholder="Name the new section, e.g. Chapter 1"
            placeholderTextColor={videoColors.inkFaint}
            value={newSection}
            onChangeText={setNewSection}
            autoFocus
          />
          {newSection.trim().length > 0 ? (
            <Text style={styles.newSectionHint}>
              "{newSection.trim()}" is created under {classCategoryLabel(category)} when this class is saved.
            </Text>
          ) : null}
        </>
      ) : null}

      <Text style={styles.label}>Class title</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. Bhagavad Gita Chapter 1 - Introduction"
        placeholderTextColor={videoColors.inkFaint}
        value={title}
        onChangeText={setTitle}
      />

      <Text style={styles.label}>YouTube link</Text>
      <TextInput
        style={styles.input}
        placeholder="https://www.youtube.com/watch?v=…"
        placeholderTextColor={videoColors.inkFaint}
        value={videoInput}
        onChangeText={setVideoInput}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {videoInput.trim().length > 0 && !youtubeId ? (
        <Text style={styles.errorHint}>Doesn't look like a YouTube link or video ID.</Text>
      ) : null}

      {/* Preview: the thumbnail YouTube serves for that id. It appearing is
          also the confirmation that the id was read correctly — nothing is
          downloaded, and no video is loaded until the class is opened. */}
      {youtubeId ? (
        <View style={styles.preview}>
          <Image source={{ uri: youtubeThumbnailUrl(youtubeId) }} style={styles.previewImage} />
          <Text style={styles.previewCaption}>Video ID: {youtubeId}</Text>
        </View>
      ) : null}

      {/* Chapters. Authored here rather than in Supabase Studio, which is
          what the source spec chose only because that product had no admin
          UI at all. This is also what guarantees the chapter scrubber has
          something to show: lecture descriptions frequently carry no
          timestamps, and the parser is strict by design. */}
      <Text style={styles.label}>Chapters</Text>
      <Text style={styles.hint}>
        Divides the seek bar into labelled segments. Seeded from the video's description when it
        listed timestamps. Remove every row to fall back to whatever the description says.
      </Text>

      {chapterDrafts.map((draft, index) => (
        <View key={index} style={styles.chapterRow}>
          <TextInput
            style={StyleSheet.flatten([styles.input, styles.chapterTime])}
            value={draft.time}
            onChangeText={(text) =>
              setChapterDrafts((rows) =>
                rows.map((row, i) => (i === index ? { ...row, time: text } : row)),
              )
            }
            placeholder="0:00"
            placeholderTextColor={videoColors.inkFaint}
            keyboardType="numbers-and-punctuation"
            autoCorrect={false}
            accessibilityLabel={`Chapter ${index + 1} timecode`}
          />
          <TextInput
            style={StyleSheet.flatten([styles.input, styles.chapterLabel])}
            value={draft.label}
            onChangeText={(text) =>
              setChapterDrafts((rows) =>
                rows.map((row, i) => (i === index ? { ...row, label: text } : row)),
              )
            }
            placeholder="What happens here"
            placeholderTextColor={videoColors.inkFaint}
            accessibilityLabel={`Chapter ${index + 1} label`}
          />
          <Pressable
            onPress={() => setChapterDrafts((rows) => rows.filter((_, i) => i !== index))}
            style={styles.chapterRemove}
            accessibilityRole="button"
            accessibilityLabel={`Remove chapter ${index + 1}`}
          >
            <Text style={styles.chapterRemoveText}>✕</Text>
          </Pressable>
        </View>
      ))}

      <Pressable
        onPress={() => setChapterDrafts((rows) => [...rows, { time: "", label: "" }])}
        style={({ pressed }) => [styles.chip, pressed && styles.chipPressed, styles.addChapter]}
        accessibilityRole="button"
      >
        <Text style={styles.chipText}>+ CHAPTER</Text>
      </Pressable>

      {hasIncompleteChapter ? (
        <Text style={styles.errorHint}>
          Every chapter needs a timecode like 4:09 and a label.
        </Text>
      ) : null}

      <Pressable
        style={({ pressed }) => [styles.submitButton, (pressed || !canSubmit) && styles.submitButtonDisabled]}
        onPress={handleSubmit}
        disabled={!canSubmit}
      >
        <Text style={styles.submitButtonText}>
          {isSaving ? "Saving…" : isEditing ? "Save changes" : "Add class"}
        </Text>
      </Pressable>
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
    gap: spacing.sm,
    paddingBottom: spacing.huge,
  },
  note: {
    ...videoTypography.body,
    color: videoColors.inkMute,
  },
  label: {
    ...videoTypography.label,
    color: videoColors.inkMute,
    marginTop: spacing.lg,
    marginBottom: spacing.xs,
  },
  input: {
    ...videoTypography.body,
    color: videoColors.ink,
    backgroundColor: videoColors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: videoColors.hairline,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 44,
  },
  newSectionInput: {
    marginTop: spacing.sm,
  },
  hint: {
    ...videoTypography.body,
    color: videoColors.inkMute,
    marginBottom: spacing.sm,
  },
  errorHint: {
    ...videoTypography.body,
    color: videoColors.danger,
    marginTop: spacing.xs,
  },
  newSectionHint: {
    ...videoTypography.body,
    color: videoColors.accent,
    marginTop: spacing.sm,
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
    backgroundColor: videoColors.surface,
    borderWidth: 1,
    borderColor: videoColors.hairline,
  },
  chipActive: {
    backgroundColor: videoColors.accent,
    borderColor: videoColors.accent,
  },
  chipPressed: {
    backgroundColor: videoColors.surface2,
  },
  addChapter: {
    alignSelf: "flex-start",
    marginTop: spacing.sm,
  },
  chapterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  chapterTime: {
    // Wide enough for 1:02:03 in the mono face and no wider — the label is
    // what should get the room.
    width: 84,
    ...videoTypography.timecode,
    fontSize: 13,
    color: videoColors.ink,
    textAlign: "center",
  },
  chapterLabel: {
    flex: 1,
  },
  chapterRemove: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  chapterRemoveText: {
    ...videoTypography.body,
    color: videoColors.inkMute,
  },
  chipText: {
    ...videoTypography.label,
    color: videoColors.inkMute,
  },
  chipTextActive: {
    color: videoColors.onAccent,
  },
  preview: {
    marginTop: spacing.md,
    alignItems: "flex-start",
    gap: spacing.xs,
  },
  previewImage: {
    width: 176,
    height: 99,
    borderRadius: 6,
    backgroundColor: videoColors.surface2,
  },
  previewCaption: {
    ...videoTypography.meta,
    color: videoColors.inkMute,
  },
  submitButton: {
    marginTop: spacing.xxl,
    backgroundColor: videoColors.accent,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  submitButtonDisabled: {
    backgroundColor: videoColors.surface2,
  },
  submitButtonText: {
    ...videoTypography.label,
    color: videoColors.onAccent,
  },
});
