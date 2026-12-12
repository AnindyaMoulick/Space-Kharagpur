import { useRef, useState } from "react";
import { Alert, Linking, Platform, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { publicFormUrl, useEvent, useForm, useProfile, useSaveForm } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { Button, Centered, Hint, StatusPill, formStyles } from "../../../components/forms/ui";
import { QrCode, type QrCodeHandle } from "../../../components/forms/QrCode";
import { saveImageToGallery } from "../../../utils/mediaLibrary";
import { formatDateTime } from "../../../utils/dateTime";

/**
 * The form's public link and QR, ready for posters and WhatsApp: share the
 * link as text, share or save the QR as an image, open or close the form.
 */
export default function ShareFormScreen() {
  const { formId } = useLocalSearchParams<{ formId: string }>();
  const { isAdmin } = useProfile();
  const form = useForm(formId);
  const event = useEvent(form.data?.event_id ?? undefined);
  const saveForm = useSaveForm();
  const qrRef = useRef<QrCodeHandle>(null);
  const [busy, setBusy] = useState(false);

  if (!isAdmin) return <Centered>Only admins can share forms.</Centered>;
  if (form.error) return <Centered>Couldn’t load this form: {form.error.message}</Centered>;
  if (!form.data) return <Centered>Loading…</Centered>;

  const f = form.data;
  const url = publicFormUrl(f.slug);
  const closedByDeadline = f.deadline != null && new Date(f.deadline) <= new Date();
  const accepting = f.status === "open" && !closedByDeadline && event.data?.status === "published";
  const fileName = `form-qr-${f.slug}`;

  const shareLink = () =>
    Share.share({
      message: `${f.title}${event.data ? ` — ${event.data.name}` : ""}\nRegister here: ${url}`,
    }).catch(() => undefined);

  const withQrImage = async (action: "share" | "save") => {
    setBusy(true);
    try {
      const image = await qrRef.current?.toBase64();
      if (!image) throw new Error("The QR isn't ready yet.");

      if (Platform.OS === "web") {
        const link = document.createElement("a");
        link.href = `data:${image.mimeType};base64,${image.base64}`;
        link.download = `${fileName}.gif`;
        link.click();
        return;
      }

      const path = `${FileSystem.cacheDirectory}${fileName}.png`;
      await FileSystem.writeAsStringAsync(path, image.base64, { encoding: FileSystem.EncodingType.Base64 });
      if (action === "save") {
        const saved = await saveImageToGallery(path);
        Alert.alert(saved ? "Saved" : "Permission needed", saved ? "The QR is in your gallery." : "Allow photo access to save it.");
      } else {
        await Sharing.shareAsync(path, { mimeType: "image/png", dialogTitle: f.title });
      }
    } catch (error) {
      Alert.alert("Couldn't do that", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const toggleOpen = () =>
    saveForm.mutate(
      { id: f.id, status: f.status === "open" ? "closed" : "open" },
      { onError: (error) => Alert.alert("Couldn't update", error instanceof Error ? error.message : "") },
    );

  return (
    <ScrollView style={formStyles.screen} contentContainerStyle={formStyles.content}>
      <Stack.Screen options={{ title: "Share Form" }} />

      <Text style={styles.title}>{f.title}</Text>
      {event.data ? <Text style={styles.meta}>{event.data.name}</Text> : null}
      <View style={{ marginTop: spacing.xs }}>
        <StatusPill
          label={accepting ? "Accepting responses" : "Not accepting responses"}
          tone={accepting ? "good" : "muted"}
        />
      </View>
      {!accepting ? (
        <Hint>
          {event.data?.status !== "published"
            ? "The event isn't Published yet — publish it to open the form."
            : closedByDeadline
              ? `The deadline passed (${formatDateTime(f.deadline)}).`
              : "The form is closed."}
        </Hint>
      ) : null}

      <View style={styles.qrCard}>
        <QrCode ref={qrRef} value={url} size={240} />
        <Text style={styles.url} selectable>
          {url}
        </Text>
      </View>

      <Button title="Share link (WhatsApp, etc.)" onPress={shareLink} />
      <Button title={busy ? "Preparing…" : "Share QR image"} onPress={() => withQrImage("share")} disabled={busy} variant="outline" />
      {Platform.OS !== "web" ? (
        <Button title="Save QR to gallery" onPress={() => withQrImage("save")} disabled={busy} variant="outline" />
      ) : (
        <Button title="Download QR" onPress={() => withQrImage("save")} disabled={busy} variant="outline" />
      )}
      <Button title="Open the form" variant="outline" onPress={() => Linking.openURL(url)} />
      <Hint>The public form page goes live in Phase 3. Until then this link won’t open.</Hint>

      <Button
        title={f.status === "open" ? "Close the form" : "Re-open the form"}
        variant={f.status === "open" ? "danger" : "primary"}
        onPress={toggleOpen}
        disabled={saveForm.isPending}
      />
      <Button title="Edit questions" variant="outline" onPress={() => router.push(`/events/form-edit?formId=${f.id}`)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.h3, color: colors.text },
  meta: { ...typography.caption, color: colors.neutral[600] },
  qrCard: {
    marginTop: spacing.lg,
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.neutral[0],
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.lg,
  },
  url: { ...typography.caption, color: colors.neutral[700], textAlign: "center" },
});
