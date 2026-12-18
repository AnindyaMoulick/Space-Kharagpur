import { useEffect, useState } from "react";
import { Alert, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import {
  istToday,
  useCan,
  useDarshanDailyLink,
  useDeleteDarshanDailyLink,
  useSaveDarshanDailyLink,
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
import { DRIVE_DARSHAN } from "../../../constants/driveDarshan";
import { extractDriveFolderId } from "../../../utils/driveDarshan";
import { confirmDestructive } from "../../../utils/confirm";

/**
 * Manage daily darshan Google Drive folder links & optional captions.
 * Photos are stored strictly in Google Drive (never Supabase Storage).
 * Restricted to admins and devotees holding `manage_darshan` (enforced by RLS).
 */
export default function DailyDriveLinkScreen() {
  const navigation = useNavigation();
  const { date: paramDate } = useLocalSearchParams<{ date?: string }>();
  const canManage = useCan().can("manage_darshan");

  const initialDate = paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate) ? paramDate : istToday();
  const [darshanDate, setDarshanDate] = useState(initialDate);
  const { data: existing } = useDarshanDailyLink(darshanDate);
  const save = useSaveDarshanDailyLink();
  const remove = useDeleteDarshanDailyLink();

  const [folderInput, setFolderInput] = useState(existing?.drive_folder_id ?? "");
  const [title, setTitle] = useState(existing?.title ?? "");
  const [caption, setCaption] = useState(existing?.caption ?? "");

  const syncKey = `${darshanDate}:${existing?.drive_folder_id ?? ""}:${existing?.updated_at ?? ""}`;
  const [seenSyncKey, setSeenSyncKey] = useState(syncKey);
  if (syncKey !== seenSyncKey) {
    setSeenSyncKey(syncKey);
    setFolderInput(existing?.drive_folder_id ?? "");
    setTitle(existing?.title ?? "");
    setCaption(existing?.caption ?? "");
  }

  useEffect(() => {
    navigation.setOptions({ title: "Daily Drive Link" });
  }, [navigation]);

  if (!canManage) {
    return (
      <View style={styles.centered}>
        <Text style={styles.message}>Only admins with Darshan permission can manage daily darshan links.</Text>
      </View>
    );
  }

  const parsedFolderId = extractDriveFolderId(folderInput);
  const busy = save.isPending || remove.isPending;
  const canSave = Boolean(parsedFolderId) && Boolean(darshanDate) && !busy;

  const openRootDrive = () => {
    if (!DRIVE_DARSHAN.parentFolderId) {
      Alert.alert("Google Drive not configured", "Set EXPO_PUBLIC_DARSHAN_DRIVE_FOLDER in your environment.");
      return;
    }
    Linking.openURL(
      `https://drive.google.com/drive/folders/${encodeURIComponent(DRIVE_DARSHAN.parentFolderId)}`,
    ).catch(() => Alert.alert("Could not open Google Drive"));
  };

  const onSave = async () => {
    if (!parsedFolderId) {
      Alert.alert("Invalid Drive link", "Paste a valid public Google Drive folder link or folder ID.");
      return;
    }
    try {
      await save.mutateAsync({
        darshanDate,
        driveFolderId: parsedFolderId,
        title,
        caption,
      });
      Alert.alert("Daily Drive link saved", `Darshan for ${darshanDate} now loads from the linked Google Drive folder.`);
      router.back();
    } catch (e) {
      Alert.alert("Could not save", e instanceof Error ? e.message : "Please try again.");
    }
  };

  const onRemove = async () => {
    if (!existing) return;
    const ok = await confirmDestructive(
      "Remove custom folder link?",
      `Darshan for ${darshanDate} will revert to the automatic ${darshanDate} subfolder in Google Drive.`,
      "Remove",
    );
    if (!ok) return;
    remove.mutate(darshanDate, {
      onSuccess: () => router.back(),
      onError: (e) => Alert.alert("Could not remove", e instanceof Error ? e.message : "Please try again."),
    });
  };

  return (
    <KeyboardAwareScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.infoCard}>
        <Text style={styles.infoTitle}>Photos live in Google Drive</Text>
        <Text style={styles.infoText}>
          Create a folder named <Text style={styles.mono}>{darshanDate}</Text> inside your{" "}
          <Text style={styles.bold}>SPACE Darshan</Text> Google Drive folder and upload photos there — they appear
          automatically with no extra setup.
        </Text>
        <Pressable
          onPress={openRootDrive}
          accessibilityRole="button"
          style={({ pressed }) => [styles.driveBtn, pressed && styles.pressed]}
        >
          <Text style={styles.driveBtnText}>Open SPACE Darshan in Google Drive →</Text>
        </Pressable>
      </View>

      <Text style={styles.sectionNote}>
        Optional: link a different public Google Drive folder or add a title/caption for a specific date below.
      </Text>

      <FormLabel required>Darshan Date</FormLabel>
      <DateField
        value={darshanDate}
        onChange={(next) => {
          if (next) setDarshanDate(next);
        }}
      />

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
            ? `Folder ID: ${parsedFolderId}`
            : "Paste a Google Drive folder URL (…/folders/<ID>) or folder ID."}
        </FormHint>
      ) : (
        <FormHint>Make sure the Google Drive folder is shared as “Anyone with the link can view”.</FormHint>
      )}

      <FormLabel>Title (optional)</FormLabel>
      <FormInput value={title} onChangeText={setTitle} placeholder="e.g. Ekadasi Shringar Darshan" maxLength={120} />

      <FormLabel>Caption (optional)</FormLabel>
      <FormInput
        value={caption}
        onChangeText={setCaption}
        placeholder="Short note or verse for this day's darshan…"
        multiline
      />

      <View style={styles.actions}>
        <FormButton title="Cancel" variant="outline" onPress={() => router.back()} disabled={busy} />
        <FormButton title="Save Link" onPress={onSave} loading={save.isPending} disabled={!canSave} />
      </View>

      {existing ? (
        <View style={styles.removeRow}>
          <FormButton
            title="Remove Custom Link"
            variant="danger"
            onPress={onRemove}
            loading={remove.isPending}
            disabled={busy}
          />
        </View>
      ) : null}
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
    paddingTop: spacing.md,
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
  infoCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.md + 2,
    gap: spacing.sm,
  },
  infoTitle: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  infoText: {
    ...typography.caption,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textBody,
  },
  mono: {
    fontFamily: fontFamily.semiBold,
    color: colors.textPrimary,
  },
  bold: {
    fontFamily: fontFamily.semiBold,
    color: colors.textPrimary,
  },
  driveBtn: {
    alignSelf: "flex-start",
    backgroundColor: colors.accentSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.full,
    marginTop: 2,
  },
  driveBtnText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 13,
    color: colors.accent,
  },
  pressed: {
    opacity: 0.78,
  },
  sectionNote: {
    ...typography.caption,
    color: colors.primaryDark,
    marginTop: spacing.lg,
  },
  actions: {
    flexDirection: "row",
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  removeRow: {
    marginTop: spacing.md,
  },
});
