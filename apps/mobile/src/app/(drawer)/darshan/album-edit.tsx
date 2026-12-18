import { useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import {
  useCan,
  useDarshanAlbums,
  useSaveDarshanAlbum,
} from "@space-kharagpur/api";
import { colors, fontFamily, radii, spacing, typography } from "@space-kharagpur/ui";
import { KeyboardAwareScrollView } from "../../../components/keyboard";
import {
  DateField,
  FormButton,
  FormHint,
  FormInput,
  FormLabel,
} from "../../../components/homeContent/formParts";
import { DrivePhoto } from "../../../components/darshan/DrivePhoto";
import { useDriveFestivalFolders, useDriveFolderCover } from "../../../hooks/useDriveDarshan";
import { extractDriveFileId, extractDriveFolderId } from "../../../utils/driveDarshan";
import { confirmDestructive } from "../../../utils/confirm";

/**
 * Create or edit a Featured / Festival Deity Darshan album backed by a
 * Google Drive folder (no photos stored in Supabase Storage).
 * Restricted to admins and devotees holding `manage_darshan` (enforced by RLS).
 */
export default function EditDarshanAlbumScreen() {
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const canManage = useCan().can("manage_darshan");
  const { data: albums = [] } = useDarshanAlbums();
  const existing = id ? albums.find((a) => a.id === id) : undefined;
  const { data: discoveredFolders = [] } = useDriveFestivalFolders(canManage);
  const save = useSaveDarshanAlbum();

  const [title, setTitle] = useState(existing?.title ?? "");
  const [folderInput, setFolderInput] = useState(existing?.drive_folder_id ?? "");
  const [coverInput, setCoverInput] = useState(existing?.cover_drive_file_id ?? "");
  const [festivalDate, setFestivalDate] = useState<string | null>(existing?.festival_date ?? null);
  const [badgeLabel, setBadgeLabel] = useState(existing?.badge_label ?? "Deity Darshan");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [isFeatured, setIsFeatured] = useState(existing?.is_featured ?? true);

  const [filledFor, setFilledFor] = useState<string | null>(existing?.id ?? null);
  if (existing && filledFor !== existing.id) {
    setFilledFor(existing.id);
    setTitle(existing.title);
    setFolderInput(existing.drive_folder_id);
    setCoverInput(existing.cover_drive_file_id ?? "");
    setFestivalDate(existing.festival_date);
    setBadgeLabel(existing.badge_label);
    setDescription(existing.description);
    setIsFeatured(existing.is_featured);
  }

  useEffect(() => {
    navigation.setOptions({ title: existing ? "Edit Festival Album" : "New Festival Album" });
  }, [navigation, existing]);

  const parsedFolderId = extractDriveFolderId(folderInput);
  const parsedCoverId = coverInput.trim() ? extractDriveFileId(coverInput) : null;
  const { photo: previewCover } = useDriveFolderCover(parsedFolderId, parsedCoverId);

  if (!canManage) {
    return (
      <View style={styles.centered}>
        <Text style={styles.message}>Only admins with Darshan permission can manage festival albums.</Text>
      </View>
    );
  }

  if (id && !existing) {
    return (
      <View style={styles.centered}>
        <Text style={styles.message}>This album could not be found. It may have been removed.</Text>
      </View>
    );
  }

  const busy = save.isPending;
  const coverValid = !coverInput.trim() || Boolean(parsedCoverId);
  const canSave = title.trim().length > 0 && Boolean(parsedFolderId) && coverValid && !busy;

  const dirty =
    title !== (existing?.title ?? "") ||
    folderInput !== (existing?.drive_folder_id ?? "") ||
    coverInput !== (existing?.cover_drive_file_id ?? "") ||
    festivalDate !== (existing?.festival_date ?? null) ||
    badgeLabel !== (existing?.badge_label ?? "Deity Darshan") ||
    description !== (existing?.description ?? "") ||
    isFeatured !== (existing?.is_featured ?? true);

  const onCancel = async () => {
    if (dirty && !(await confirmDestructive("Discard changes?", "What you entered will be lost.", "Discard"))) return;
    router.back();
  };

  const onSave = async () => {
    if (!parsedFolderId) {
      Alert.alert("Google Drive folder required", "Pick a Drive folder or paste a valid Google Drive folder link.");
      return;
    }
    if (!coverValid) {
      Alert.alert("Invalid cover link", "Leave cover blank for auto-cover, or paste a valid Google Drive file link/ID.");
      return;
    }
    try {
      const saved = await save.mutateAsync({
        existing,
        title,
        description,
        festivalDate,
        driveFolderId: parsedFolderId,
        coverDriveFileId: parsedCoverId,
        badgeLabel: badgeLabel.trim() || "Deity Darshan",
        isFeatured,
      });

      if (existing) {
        Alert.alert("Album updated", `"${saved.title}" has been saved.`);
        router.back();
      } else {
        Alert.alert("Album created", `"${saved.title}" now loads its photos directly from Google Drive.`);
        router.replace({ pathname: "/darshan/album/[albumId]", params: { albumId: saved.id } });
      }
    } catch (e) {
      Alert.alert("Could not save album", e instanceof Error ? e.message : "Please try again.");
    }
  };

  return (
    <KeyboardAwareScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* Quick-pick from non-date subfolders inside SPACE Darshan / Festivals */}
      {discoveredFolders.length > 0 ? (
        <>
          <FormLabel>Pick from SPACE Darshan Drive</FormLabel>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {discoveredFolders.map((folder) => {
              const active = parsedFolderId === folder.id;
              return (
                <Pressable
                  key={folder.id}
                  onPress={() => {
                    setFolderInput(folder.id);
                    if (!title.trim()) setTitle(folder.name);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
                    {folder.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <FormHint>Tap a subfolder from Google Drive or paste any public Drive folder link below.</FormHint>
        </>
      ) : null}

      <FormLabel required>Google Drive Folder Link or ID</FormLabel>
      <FormInput
        value={folderInput}
        onChangeText={setFolderInput}
        placeholder="https://drive.google.com/drive/folders/…"
        autoCapitalize="none"
        autoCorrect={false}
      />
      {folderInput.trim().length > 0 ? (
        <FormHint tone={parsedFolderId ? undefined : "error"}>
          {parsedFolderId
            ? `Linked Drive folder ID: ${parsedFolderId}`
            : "Paste a Google Drive folder URL (…/folders/<ID>) or folder ID."}
        </FormHint>
      ) : (
        <FormHint>All photos in this public Google Drive folder appear in the album.</FormHint>
      )}

      {/* Live Drive cover preview */}
      {previewCover ? (
        <View style={styles.previewBox}>
          <Text style={styles.previewLabel}>Cover Preview (from Google Drive)</Text>
          <View style={styles.previewFrame}>
            <DrivePhoto photo={previewCover} style={StyleSheet.absoluteFill} contentFit="cover" spinnerColor={colors.accent} />
          </View>
        </View>
      ) : null}

      <FormLabel required>Festival / Album Title</FormLabel>
      <FormInput
        value={title}
        onChangeText={setTitle}
        placeholder="e.g. Radhastami 2026"
        maxLength={120}
      />

      <FormLabel>Festival Date (optional)</FormLabel>
      <DateField value={festivalDate} onChange={setFestivalDate} clearable />

      <FormLabel>Custom Cover Drive File Link / ID (optional)</FormLabel>
      <FormInput
        value={coverInput}
        onChangeText={setCoverInput}
        placeholder="Leave blank to use the first photo in the folder"
        autoCapitalize="none"
        autoCorrect={false}
      />
      {coverInput.trim().length > 0 && !parsedCoverId ? (
        <FormHint tone="error">Paste a Google Drive file URL (…/file/d/&lt;ID&gt;/view) or file ID.</FormHint>
      ) : null}

      <FormLabel>Badge Label</FormLabel>
      <FormInput
        value={badgeLabel}
        onChangeText={setBadgeLabel}
        placeholder="Deity Darshan"
        maxLength={40}
      />

      <FormLabel>Description</FormLabel>
      <FormInput
        value={description}
        onChangeText={setDescription}
        placeholder="Short preview of the festival darshan and celebration…"
        multiline
      />

      <View style={styles.switchCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.switchTitle}>Show in Featured Albums</Text>
          <Text style={styles.switchHint}>Highlight this festival album in the horizontal carousel.</Text>
        </View>
        <Switch
          value={isFeatured}
          onValueChange={setIsFeatured}
          trackColor={{ true: colors.saffron[300], false: colors.neutral[200] }}
          thumbColor={isFeatured ? colors.accent : colors.neutral[0]}
        />
      </View>

      <View style={styles.actions}>
        <FormButton title="Cancel" variant="outline" onPress={onCancel} disabled={busy} />
        <FormButton
          title={existing ? "Save Album" : "Create Album"}
          onPress={onSave}
          loading={busy}
          disabled={!canSave}
        />
      </View>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.huge,
  },
  centered: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  message: {
    ...typography.body,
    color: colors.textBody,
    textAlign: "center",
  },
  chips: {
    gap: spacing.xs + 2,
    paddingVertical: 4,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  chipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  chipText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 13,
    color: colors.primaryDark,
  },
  chipTextActive: {
    color: "#FFFFFF",
  },
  previewBox: {
    marginTop: spacing.md,
    gap: spacing.xs + 2,
  },
  previewLabel: {
    ...typography.caption,
    color: colors.textBody,
  },
  previewFrame: {
    width: "100%",
    aspectRatio: 16 / 10,
    borderRadius: radii.lg,
    overflow: "hidden",
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  switchCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  switchTitle: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  switchHint: {
    ...typography.caption,
    color: colors.textBody,
  },
  actions: {
    flexDirection: "row",
    gap: spacing.md,
    marginTop: spacing.xl,
  },
});
