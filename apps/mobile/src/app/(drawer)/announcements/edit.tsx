import { useEffect, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { useAnnouncements, useProfile, useSaveAnnouncement } from "@space-kharagpur/api";
import { spacing, typography } from "@space-kharagpur/ui";
import { KeyboardAwareScrollView } from "../../../components/keyboard";
import { useThemedStyles } from "../../../theme/ThemeProvider";
import type { AppTheme } from "../../../theme/themes";
import {
  CharCounter,
  DateField,
  FormButton,
  FormHint,
  FormInput,
  FormLabel,
  ImageField,
} from "../../../components/homeContent/formParts";
import { ColorField } from "../../../components/homeContent/ColorField";
import { compressToWebp, pickImage, type PickedImage } from "../../../utils/imageUpload";
import { confirmDestructive } from "../../../utils/confirm";

const TITLE_MAX = 80;

/** Add or edit an announcement. Admins only (and RLS refuses anyone else). */
export default function EditAnnouncementScreen() {
  const styles = useThemedStyles(makeStyles);
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { isAdmin } = useProfile();
  const { data } = useAnnouncements();
  const existing = id ? data?.find((a) => a.id === id) : undefined;
  const save = useSaveAnnouncement();

  const [picked, setPicked] = useState<PickedImage | null>(null);
  const [removedImage, setRemovedImage] = useState(false);
  const [title, setTitle] = useState(existing?.title ?? "");
  const [text, setText] = useState(existing?.text ?? "");
  const [showUntil, setShowUntil] = useState<string | null>(existing?.show_until ?? null);
  const [cardColor, setCardColor] = useState<string | null>(existing?.card_color ?? null);
  const [preparing, setPreparing] = useState(false);

  // Fill the fields once the item arrives (e.g. opened before the list loaded).
  const [filledFor, setFilledFor] = useState(existing?.id ?? null);
  if (existing && filledFor !== existing.id) {
    setFilledFor(existing.id);
    setTitle(existing.title ?? "");
    setText(existing.text ?? "");
    setShowUntil(existing.show_until);
    setCardColor(existing.card_color);
  }

  useEffect(() => {
    navigation.setOptions({ title: existing ? "Edit Announcement" : "New Announcement" });
  }, [navigation, existing]);

  if (!isAdmin) {
    return (
      <View style={styles.centered}>
        <Text style={styles.message}>Only admins can add or edit announcements.</Text>
      </View>
    );
  }
  if (id && !existing) {
    return (
      <View style={styles.centered}>
        <Text style={styles.message}>This announcement couldn&apos;t be found. It may have been deleted.</Text>
      </View>
    );
  }

  const imageUri = picked?.uri ?? (removedImage ? null : (existing?.image_url ?? null));
  const dirty =
    Boolean(picked) ||
    removedImage ||
    title !== (existing?.title ?? "") ||
    text !== (existing?.text ?? "") ||
    showUntil !== (existing?.show_until ?? null) ||
    cardColor !== (existing?.card_color ?? null);
  const busy = preparing || save.isPending;
  // The image is optional, but an empty announcement isn't: it needs at
  // least an image, a title or some text.
  const hasContent = Boolean(imageUri) || Boolean(title.trim()) || Boolean(text.trim());
  const canPost = hasContent && title.length <= TITLE_MAX && !busy;

  const onPick = async (source: "library" | "camera") => {
    const image = await pickImage(source);
    if (image) {
      setPicked(image);
      setRemovedImage(false);
    }
  };

  const onRemoveImage = () => {
    setPicked(null);
    if (existing?.image_url) setRemovedImage(true);
  };

  const onCancel = async () => {
    if (dirty && !(await confirmDestructive("Discard changes?", "What you entered will be lost.", "Discard"))) return;
    router.back();
  };

  const onPost = async () => {
    try {
      setPreparing(true);
      const image = picked ? await compressToWebp(picked) : undefined;
      setPreparing(false);
      await save.mutateAsync({
        existing,
        image,
        removeImage: removedImage && !picked,
        title: title.trim() || null,
        text: text.trim() || null,
        // The colour only matters without an image.
        cardColor: imageUri ? null : cardColor,
        showUntil,
      });
      Alert.alert(existing ? "Announcement updated" : "Announcement posted", "Everyone will see it on the home screen.");
      router.back();
    } catch (e) {
      setPreparing(false);
      Alert.alert("Couldn't save", e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <KeyboardAwareScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <FormLabel>Poster image</FormLabel>
      <ImageField uri={imageUri} onPick={onPick} onRemove={imageUri ? onRemoveImage : undefined} busy={busy} />
      <FormHint>Best size: wide image (16:9), e.g. 1600 × 900</FormHint>

      <FormLabel>Title</FormLabel>
      <FormInput value={title} onChangeText={setTitle} placeholder="e.g. Sunday Love Feast" maxLength={TITLE_MAX + 20} />
      <CharCounter value={title} max={TITLE_MAX} />

      <FormLabel>Details</FormLabel>
      <FormInput value={text} onChangeText={setText} placeholder="Optional details" multiline />

      {!imageUri ? (
        <>
          <FormLabel>Card colour</FormLabel>
          <FormHint>Without an image, the announcement shows as a coloured card.</FormHint>
          <ColorField value={cardColor} onChange={setCardColor} title={title} text={text} />
        </>
      ) : null}

      <FormLabel>Show until</FormLabel>
      <DateField value={showUntil} onChange={setShowUntil} placeholder="Always (until deleted)" clearable />
      <FormHint>After this date it leaves the home screen but stays under See All → Past.</FormHint>

      {!hasContent ? <FormHint>Add an image, a title or some details to post.</FormHint> : null}

      <View style={styles.buttons}>
        <FormButton title="Cancel" variant="outline" onPress={onCancel} disabled={busy} />
        <FormButton title={existing ? "Save" : "Post"} onPress={onPost} loading={busy} disabled={!canPost} />
      </View>
      {preparing ? <FormHint>Compressing image…</FormHint> : save.isPending ? <FormHint>Posting…</FormHint> : null}
    </KeyboardAwareScrollView>
  );
}

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: t.background,
    },
    content: {
      padding: spacing.lg,
      paddingBottom: spacing.xxxl,
    },
    buttons: {
      flexDirection: "row",
      gap: spacing.md,
      marginTop: spacing.xl,
      marginBottom: spacing.sm,
    },
    centered: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.xl,
      backgroundColor: t.background,
    },
    message: {
      ...typography.body,
      color: t.textSecondary,
      textAlign: "center",
    },
  });
