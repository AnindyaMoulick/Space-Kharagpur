import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "../../../components/keyboard";
import { Stack, router, useLocalSearchParams } from "expo-router";
import {
  useCreateNotification,
  useNotification,
  useProfile,
  useServices,
  useUpdateNotification,
  useYatras,
  type ComposeLink,
  type NotificationType,
  useCan,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";

type LinkKind = ComposeLink["kind"];
type Timing = "now" | "scheduled";

export default function ComposeNotificationScreen() {
  const { notificationId } = useLocalSearchParams<{ notificationId?: string }>();
  const isEditing = Boolean(notificationId);
  const { devotee } = useProfile();
  const canManage = useCan().can("manage_announcements");
  const { data: existing } = useNotification(notificationId);
  const { data: services } = useServices();
  const { data: yatras } = useYatras();
  const createNotification = useCreateNotification();
  const updateNotification = useUpdateNotification();

  const [type, setType] = useState<NotificationType>("general");
  const [message, setMessage] = useState("");
  const [linkKind, setLinkKind] = useState<LinkKind>("none");
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [yatraId, setYatraId] = useState<string | null>(null);
  const [timing, setTiming] = useState<Timing>("now");
  const [sendAt, setSendAt] = useState("");

  useEffect(() => {
    if (!existing) return;
    setType(existing.type);
    setMessage(existing.message);
    if (existing.service_id) {
      setLinkKind("service");
      setServiceId(existing.service_id);
    } else if (existing.yatra_id) {
      setLinkKind("yatra");
      setYatraId(existing.yatra_id);
    }
    if (existing.send_at) {
      setTiming("scheduled");
      setSendAt(existing.send_at.slice(0, 16));
    }
  }, [existing]);

  if (!canManage) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>You don’t have permission to compose notifications.</Text>
      </View>
    );
  }

  const link: ComposeLink =
    linkKind === "service" && serviceId
      ? { kind: "service", serviceId }
      : linkKind === "yatra" && yatraId
        ? { kind: "yatra", yatraId }
        : { kind: "none" };

  const canSubmit =
    message.trim().length > 0 &&
    (linkKind === "none" || (linkKind === "service" && serviceId) || (linkKind === "yatra" && yatraId)) &&
    (timing === "now" || sendAt.trim().length > 0);

  const isSubmitting = createNotification.isPending || updateNotification.isPending;

  const handleSubmit = () => {
    if (!devotee) return;
    const onError = (error: unknown) => {
      Alert.alert("Couldn't save", error instanceof Error ? error.message : "Please try again.");
    };
    const input = {
      type,
      message: message.trim(),
      link,
      sendAt: timing === "scheduled" ? new Date(sendAt).toISOString() : null,
    };

    if (isEditing && notificationId) {
      updateNotification.mutate(
        { id: notificationId, sentBy: devotee.id, ...input },
        { onSuccess: () => router.back(), onError },
      );
    } else {
      createNotification.mutate({ sentBy: devotee.id, ...input }, { onSuccess: () => router.back(), onError });
    }
  };

  return (
    <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: isEditing ? "Edit Notification" : "Compose" }} />

      <Text style={styles.label}>Type</Text>
      <SegmentedControl
        options={[
          { value: "general", label: "General" },
          { value: "reminder", label: "Reminder" },
        ]}
        value={type}
        onChange={(value) => setType(value as NotificationType)}
      />

      <Text style={styles.label}>Message</Text>
      <TextInput
        style={styles.textArea}
        placeholder="Write your announcement…"
        placeholderTextColor={colors.neutral[400]}
        value={message}
        onChangeText={setMessage}
        multiline
      />

      <Text style={styles.label}>Link (optional)</Text>
      <SegmentedControl
        options={[
          { value: "none", label: "None" },
          { value: "service", label: "Seva" },
          { value: "yatra", label: "Yatra" },
        ]}
        value={linkKind}
        onChange={(value) => setLinkKind(value as LinkKind)}
      />

      {linkKind === "service" && (
        <View style={styles.pickerList}>
          {(services ?? []).map((service) => (
            <Pressable
              key={service.id}
              style={[styles.pickerRow, serviceId === service.id && styles.pickerRowActive]}
              onPress={() => setServiceId(service.id)}
            >
              <Text style={styles.pickerRowText}>{service.title}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {linkKind === "yatra" && (
        <View style={styles.pickerList}>
          {(yatras ?? []).map((yatra) => (
            <Pressable
              key={yatra.id}
              style={[styles.pickerRow, yatraId === yatra.id && styles.pickerRowActive]}
              onPress={() => setYatraId(yatra.id)}
            >
              <Text style={styles.pickerRowText}>{yatra.name}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <Text style={styles.label}>Delivery</Text>
      <SegmentedControl
        options={[
          { value: "now", label: "Send now" },
          { value: "scheduled", label: "Schedule" },
        ]}
        value={timing}
        onChange={(value) => setTiming(value as Timing)}
      />

      {timing === "scheduled" && (
        <>
          <TextInput
            style={styles.input}
            placeholder="YYYY-MM-DDTHH:mm"
            placeholderTextColor={colors.neutral[400]}
            value={sendAt}
            onChangeText={setSendAt}
            autoCapitalize="none"
          />
          <Text style={styles.hint}>
            Scheduling only sets send_at for now — actual scheduled delivery isn't wired up yet.
          </Text>
        </>
      )}

      <Pressable
        style={({ pressed }) => [
          styles.submitButton,
          (pressed || !canSubmit) && styles.submitButtonDisabled,
        ]}
        onPress={handleSubmit}
        disabled={!canSubmit || isSubmitting}
      >
        <Text style={styles.submitButtonText}>
          {isSubmitting
            ? "Saving…"
            : isEditing
              ? "Save changes"
              : timing === "now"
                ? "Send"
                : "Schedule"}
        </Text>
      </Pressable>
    </KeyboardAwareScrollView>
  );
}

function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((option) => (
        <Pressable
          key={option.value}
          style={[styles.segment, value === option.value && styles.segmentActive]}
          onPress={() => onChange(option.value)}
        >
          <Text style={[styles.segmentText, value === option.value && styles.segmentTextActive]}>
            {option.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.neutral[50],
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
  textArea: {
    ...typography.body,
    color: colors.neutral[800],
    backgroundColor: colors.neutral[0],
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.md,
    minHeight: 120,
    textAlignVertical: "top",
  },
  input: {
    ...typography.body,
    color: colors.neutral[800],
    backgroundColor: colors.neutral[0],
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.md,
    marginTop: spacing.sm,
  },
  hint: {
    ...typography.caption,
    color: colors.neutral[500],
    marginTop: spacing.xs,
  },
  segmented: {
    flexDirection: "row",
    backgroundColor: colors.neutral[100],
    borderRadius: radii.md,
    padding: 2,
  },
  segment: {
    flex: 1,
    paddingVertical: spacing.sm,
    alignItems: "center",
    borderRadius: radii.sm,
  },
  segmentActive: {
    backgroundColor: colors.neutral[0],
  },
  segmentText: {
    ...typography.label,
    color: colors.neutral[500],
  },
  segmentTextActive: {
    color: colors.text,
  },
  pickerList: {
    backgroundColor: colors.neutral[0],
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginTop: spacing.sm,
    overflow: "hidden",
  },
  pickerRow: {
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral[100],
  },
  pickerRowActive: {
    backgroundColor: colors.saffron[50],
  },
  pickerRowText: {
    ...typography.body,
    color: colors.neutral[800],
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
    color: colors.neutral[0],
  },
});
