import { useState } from "react";
import { Alert, Image, Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "../../../components/keyboard";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import {
  todayDateString,
  useCreateDarshan,
  useDeleteDarshan,
  useProfile,
  useTodayDarshans,
  useUpdateDarshan,
  type Darshan,
  type DarshanSlot,
  useCan,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { SLOT_LABELS, SLOT_ORDER } from "../../../constants/darshan";
import { confirmDestructive } from "../../../utils/confirm";
import { DarshanThumb } from "../../../components/darshan/DarshanImage";

const MAIN_MAX_DIMENSION = 1600;
const THUMB_MAX_DIMENSION = 400;

async function manipulate(uri: string, maxDimension: number, compress: number): Promise<{ uri: string; width: number; height: number }> {
  const context = ImageManipulator.manipulate(uri).resize({ width: maxDimension });
  const image = await context.renderAsync();
  const result = await image.saveAsync({ format: SaveFormat.JPEG, compress });
  return { uri: result.uri, width: result.width, height: result.height };
}

export default function UploadDarshanScreen() {
  const { devotee } = useProfile();
  const canManage = useCan().can("manage_darshan");
  const [darshanDate, setDarshanDate] = useState(todayDateString());
  const [slot, setSlot] = useState<DarshanSlot>("mangala_aarti");
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [picked, setPicked] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [keepOriginal, setKeepOriginal] = useState(false);
  /**
   * The stage the upload is in, shown verbatim on the button. Named stages
   * rather than a bare spinner because the slow part is invisible: "Uploading
   * to Drive…" is the difference between a stalled app and a working one on a
   * temple wifi connection.
   */
  const [stage, setStage] = useState<null | "preparing" | "uploading" | "storing">(null);
  const [progress, setProgress] = useState(0);
  const isProcessing = stage !== null;

  const createDarshan = useCreateDarshan();
  const updateDarshan = useUpdateDarshan();
  const deleteDarshan = useDeleteDarshan();
  const { data: existingForDate } = useTodayDarshans(darshanDate);

  // Any signed-in devotee can add a darshan (darshans_insert RLS is
  // auth.uid() is not null, not is_admin()) — only the publish-toggle and
  // managing other people's submissions below are admin-gated per-row.
  if (!devotee) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>Sign in to add a Darshan photo.</Text>
      </View>
    );
  }

  const handlePickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission needed", "Allow photo library access to pick a Darshan image.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 1,
    });
    if (!result.canceled && result.assets[0]) {
      setPicked(result.assets[0]);
    }
  };

  const canSubmit = Boolean(picked) && darshanDate.length === 10 && !isProcessing;

  const handleSubmit = async () => {
    if (!picked) return;
    setStage("preparing");
    setProgress(0);
    try {
      // Compress client-side before upload — both a display-quality main
      // image and a small thumb for grid/archive contexts, per the spec.
      // expo-image-manipulator's SDK-57 API is context-based
      // (manipulate().resize().renderAsync().saveAsync()), not the old
      // single manipulateAsync() call — see AGENTS.md re: verify against
      // the installed SDK's docs.
      //
      // "Keep original quality" skips the main resize (the thumb is still
      // generated — a grid must never pull a full-resolution file). The
      // server's size cap still applies, and a phone camera original can
      // exceed it, which is why this is opt-in rather than the default.
      const main = keepOriginal
        ? { uri: picked.uri, width: picked.width, height: picked.height }
        : await manipulate(picked.uri, MAIN_MAX_DIMENSION, 0.85);
      const thumb = await manipulate(picked.uri, THUMB_MAX_DIMENSION, 0.7);

      const [mainBlob, thumbBlob] = await Promise.all([
        fetch(main.uri).then((r) => r.blob()),
        fetch(thumb.uri).then((r) => r.blob()),
      ]);

      setStage("uploading");
      await createDarshan.mutateAsync({
        darshanDate,
        slot,
        title: title.trim() || null,
        caption: caption.trim() || null,
        image: mainBlob,
        imageContentType: mainBlob.type || "image/jpeg",
        thumb: thumbBlob,
        thumbContentType: "image/jpeg",
        width: main.width,
        height: main.height,
        onProgress: (fraction) => {
          setProgress(fraction);
          // Bytes are all out; the wait from here is Drive writing the file
          // and the row being inserted.
          if (fraction >= 1) setStage("storing");
        },
      });

      setPicked(null);
      setTitle("");
      setCaption("");
      Alert.alert(
        "Uploaded",
        canManage
          ? "Darshan uploaded to Drive — publish it below when it's ready to show."
          : "Darshan uploaded — an admin will review and publish it.",
      );
    } catch (error) {
      Alert.alert(
        "Upload failed",
        error instanceof Error ? `${error.message}` : "Please try again.",
      );
    } finally {
      setStage(null);
      setProgress(0);
    }
  };

  const submitLabel = (() => {
    if (stage === "preparing") return "Preparing photo…";
    if (stage === "uploading") return `Uploading… ${Math.round(progress * 100)}%`;
    if (stage === "storing") return "Saving to Drive…";
    return "Add Darshan Photo";
  })();

  const handleTogglePublish = (darshan: Darshan) => {
    updateDarshan.mutate(
      { id: darshan.id, is_published: !darshan.is_published },
      {
        onError: (error) => {
          Alert.alert("Couldn't update", error instanceof Error ? error.message : "Please try again.");
        },
      },
    );
  };

  const handleDelete = async (darshan: Darshan) => {
    const confirmed = await confirmDestructive(
      "Delete this Darshan?",
      `The ${SLOT_LABELS[darshan.slot]} photo for ${darshan.darshan_date} will be removed for everyone. This can't be undone.`,
    );
    if (!confirmed) return;
    deleteDarshan.mutate(darshan, {
      onError: (error) => {
        Alert.alert("Couldn't delete", error instanceof Error ? error.message : "Please try again.");
      },
    });
  };

  return (
    <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.label}>Date</Text>
      <TextInput
        style={styles.input}
        value={darshanDate}
        onChangeText={setDarshanDate}
        placeholder="YYYY-MM-DD"
        placeholderTextColor={colors.neutral[400]}
      />

      <Text style={styles.label}>Slot</Text>
      <View style={styles.tagPicker}>
        {SLOT_ORDER.map((s) => (
          <Pressable key={s} onPress={() => setSlot(s)} style={[styles.tagChip, slot === s && styles.tagChipActive]}>
            <Text style={[styles.tagChipText, slot === s && styles.tagChipTextActive]}>{SLOT_LABELS[s]}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Photo</Text>
      <Pressable style={styles.filePicker} onPress={handlePickImage}>
        {picked ? (
          <Image source={{ uri: picked.uri }} style={styles.previewImage} />
        ) : (
          <Text style={styles.filePickerText}>Choose a photo</Text>
        )}
      </Pressable>

      <View style={styles.switchRow}>
        <View style={styles.switchText}>
          <Text style={styles.switchLabel}>Keep original quality</Text>
          <Text style={styles.hint}>
            Uploads the photo untouched instead of resizing it to {MAIN_MAX_DIMENSION}px. Slower, and
            a large original may be rejected by the size limit.
          </Text>
        </View>
        <Switch
          value={keepOriginal}
          onValueChange={setKeepOriginal}
          trackColor={{ true: colors.saffron[500] }}
        />
      </View>

      <Text style={styles.label}>Title (optional)</Text>
      <TextInput
        style={styles.input}
        value={title}
        onChangeText={setTitle}
        placeholder="e.g. Janmashtami Special Shringar"
        placeholderTextColor={colors.neutral[400]}
      />

      <Text style={styles.label}>Caption (optional)</Text>
      <TextInput
        style={[styles.input, styles.captionInput]}
        value={caption}
        onChangeText={setCaption}
        placeholder="A few words about this darshan…"
        placeholderTextColor={colors.neutral[400]}
        multiline
      />

      <Pressable
        style={({ pressed }) => [styles.submitButton, (pressed || !canSubmit) && styles.submitButtonDisabled]}
        onPress={handleSubmit}
        disabled={!canSubmit}
      >
        <Text style={styles.submitButtonText}>{submitLabel}</Text>
      </Pressable>

      {stage === "uploading" ? (
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` }]} />
        </View>
      ) : null}

      {existingForDate && existingForDate.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>Darshans for {darshanDate}</Text>
          {existingForDate.map((darshan) => {
            // Mirrors darshans_update/darshans_delete RLS exactly: admin
            // manages anything, a devotee only their own still-unpublished
            // submission — this is display logic, not the actual guard
            // (the DB enforces it either way), but showing controls that
            // would just fail is a worse experience than hiding them.
            const isOwn = darshan.created_by === devotee.id;
            const canEditThis = canManage || (isOwn && !darshan.is_published);
            return (
              <View key={darshan.id} style={styles.row}>
                <DarshanThumb darshan={darshan} style={styles.rowThumb} />
                <View style={styles.rowBody}>
                  <Text style={styles.rowTitle}>{SLOT_LABELS[darshan.slot]}</Text>
                  <Text style={styles.rowSubtitle}>{darshan.title || "No title"}</Text>
                  <Text style={styles.rowStatus}>
                    {darshan.is_published ? "Published" : isOwn ? "Pending review" : "Unpublished"}
                  </Text>
                </View>
                <View style={styles.rowActions}>
                  {canManage ? (
                    <Switch
                      value={darshan.is_published}
                      onValueChange={() => handleTogglePublish(darshan)}
                      trackColor={{ true: colors.saffron[500] }}
                    />
                  ) : null}
                  {canEditThis ? (
                    <Pressable onPress={() => handleDelete(darshan)} style={styles.deleteButton}>
                      <Text style={styles.deleteButtonText}>Delete</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            );
          })}
        </>
      ) : null}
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
  captionInput: {
    minHeight: 80,
    textAlignVertical: "top",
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
  filePicker: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    borderStyle: "dashed",
    minHeight: 160,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.card,
    overflow: "hidden",
  },
  filePickerText: {
    ...typography.body,
    color: colors.neutral[600],
  },
  previewImage: {
    width: "100%",
    height: 200,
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
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  switchText: {
    flex: 1,
  },
  switchLabel: {
    ...typography.bodyMedium,
    color: colors.text,
  },
  hint: {
    ...typography.caption,
    color: colors.neutral[500],
    marginTop: 2,
  },
  progressTrack: {
    height: 6,
    borderRadius: radii.full,
    backgroundColor: colors.neutral[200],
    overflow: "hidden",
    marginTop: spacing.sm,
  },
  progressFill: {
    height: "100%",
    backgroundColor: colors.saffron[500],
  },
  sectionTitle: {
    ...typography.label,
    color: colors.neutral[500],
    marginTop: spacing.xxl,
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.neutral[0],
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.sm,
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  rowThumb: {
    width: 56,
    height: 56,
    borderRadius: radii.sm,
    backgroundColor: colors.neutral[200],
  },
  rowBody: {
    flex: 1,
  },
  rowTitle: {
    ...typography.bodyMedium,
    color: colors.text,
  },
  rowSubtitle: {
    ...typography.caption,
    color: colors.neutral[500],
    marginTop: 2,
  },
  rowStatus: {
    ...typography.caption,
    color: colors.saffron[600],
    marginTop: 2,
  },
  rowActions: {
    alignItems: "center",
    gap: spacing.xs,
  },
  deleteButton: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  deleteButtonText: {
    ...typography.caption,
    color: colors.semantic.danger,
  },
});
