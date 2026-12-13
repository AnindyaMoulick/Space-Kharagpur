import { useEffect, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { useHomeEvents, useProfile, useSaveHomeEvent } from "@space-kharagpur/api";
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
  TimeField,
} from "../../../components/homeContent/formParts";
import { compressToWebp, pickImage, type PickedImage } from "../../../utils/imageUpload";
import { confirmDestructive } from "../../../utils/confirm";

const TITLE_MAX = 80;
const SHORT_MAX = 150;

/** Add or edit a home event. Admins only (and RLS refuses anyone else). */
export default function EditHomeEventScreen() {
  const styles = useThemedStyles(makeStyles);
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { isAdmin } = useProfile();
  const { data } = useHomeEvents();
  const existing = id ? data?.find((e) => e.id === id) : undefined;
  const save = useSaveHomeEvent();

  const [picked, setPicked] = useState<PickedImage | null>(null);
  const [removedImage, setRemovedImage] = useState(false);
  const [title, setTitle] = useState(existing?.title ?? "");
  const [eventDate, setEventDate] = useState<string | null>(existing?.event_date ?? null);
  const [eventTime, setEventTime] = useState<string | null>(existing?.event_time ?? null);
  const [shortDescription, setShortDescription] = useState(existing?.short_description ?? "");
  const [fullDescription, setFullDescription] = useState(existing?.full_description ?? "");
  const [preparing, setPreparing] = useState(false);
  const [tried, setTried] = useState(false);

  const [filledFor, setFilledFor] = useState(existing?.id ?? null);
  if (existing && filledFor !== existing.id) {
    setFilledFor(existing.id);
    setTitle(existing.title);
    setEventDate(existing.event_date);
    setEventTime(existing.event_time);
    setShortDescription(existing.short_description);
    setFullDescription(existing.full_description);
  }

  useEffect(() => {
    navigation.setOptions({ title: existing ? "Edit Event" : "New Event" });
  }, [navigation, existing]);

  if (!isAdmin) {
    return (
      <View style={styles.centered}>
        <Text style={styles.message}>Only admins can add or edit events.</Text>
      </View>
    );
  }
  if (id && !existing) {
    return (
      <View style={styles.centered}>
        <Text style={styles.message}>This event couldn&apos;t be found. It may have been deleted.</Text>
      </View>
    );
  }

  const imageUri = picked?.uri ?? (removedImage ? null : (existing?.image_url ?? null));
  const dirty =
    Boolean(picked) ||
    removedImage ||
    title !== (existing?.title ?? "") ||
    eventDate !== (existing?.event_date ?? null) ||
    eventTime !== (existing?.event_time ?? null) ||
    shortDescription !== (existing?.short_description ?? "") ||
    fullDescription !== (existing?.full_description ?? "");
  const busy = preparing || save.isPending;

  const errors = {
    title: !title.trim() ? "Enter a title." : title.length > TITLE_MAX ? `Keep the title under ${TITLE_MAX} characters.` : null,
    date: !eventDate ? "Choose the event date." : null,
    short: !shortDescription.trim()
      ? "Enter a short description."
      : shortDescription.length > SHORT_MAX
        ? `Keep it to ${SHORT_MAX} characters.`
        : null,
    full: !fullDescription.trim() ? "Enter the full description." : null,
  };
  const valid = !Object.values(errors).some(Boolean);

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

  const onSave = async () => {
    setTried(true);
    if (!valid || !eventDate) return;
    try {
      setPreparing(true);
      const image = picked ? await compressToWebp(picked) : undefined;
      setPreparing(false);
      await save.mutateAsync({
        existing,
        image,
        removeImage: removedImage && !picked,
        title: title.trim(),
        eventDate,
        eventTime,
        shortDescription: shortDescription.trim(),
        // Keep line breaks and paragraphs; only trim the ends.
        fullDescription: fullDescription.replace(/^\s+|\s+$/g, ""),
      });
      Alert.alert(existing ? "Event updated" : "Event saved", "Everyone will see it on the home screen.");
      router.back();
    } catch (e) {
      setPreparing(false);
      Alert.alert("Couldn't save", e instanceof Error ? e.message : String(e));
    }
  };

  const err = (message: string | null) => (tried && message ? <FormHint tone="error">{message}</FormHint> : null);

  return (
    <KeyboardAwareScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <FormLabel>Image</FormLabel>
      <ImageField uri={imageUri} onPick={onPick} onRemove={imageUri ? onRemoveImage : undefined} busy={busy} />

      <FormLabel required>Event title</FormLabel>
      <FormInput value={title} onChangeText={setTitle} placeholder="e.g. Sharad Purnima" maxLength={TITLE_MAX + 20} />
      {err(errors.title)}

      <FormLabel required>Event date</FormLabel>
      <DateField value={eventDate} onChange={setEventDate} />
      {err(errors.date)}

      <FormLabel>Time</FormLabel>
      <TimeField value={eventTime} onChange={setEventTime} />

      <FormLabel required>Short description</FormLabel>
      <FormInput
        value={shortDescription}
        onChangeText={setShortDescription}
        placeholder="One or two lines for the home card"
        multiline
        style={styles.shortInput}
        maxLength={SHORT_MAX + 50}
      />
      <CharCounter value={shortDescription} max={SHORT_MAX} />
      {err(errors.short)}

      <FormLabel required>Full description</FormLabel>
      <FormInput
        value={fullDescription}
        onChangeText={setFullDescription}
        placeholder="Shown after tapping See Event. Blank lines start new paragraphs."
        multiline
        style={styles.fullInput}
      />
      {err(errors.full)}

      <View style={styles.buttons}>
        <FormButton title="Cancel" variant="outline" onPress={onCancel} disabled={busy} />
        <FormButton title="Save" onPress={onSave} loading={busy} />
      </View>
      {preparing ? <FormHint>Compressing image…</FormHint> : save.isPending ? <FormHint>Saving…</FormHint> : null}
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
    shortInput: {
      minHeight: 80,
    },
    fullInput: {
      minHeight: 200,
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
