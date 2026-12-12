import { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "../../../components/keyboard";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useCreateService, useService, useUpdateService, type ServiceType, useCan } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";

export default function CreateOrEditServiceScreen() {
  const { serviceId } = useLocalSearchParams<{ serviceId?: string }>();
  const isEditing = Boolean(serviceId);
  const canManage = useCan().can("manage_seva");
  const { data: existing } = useService(serviceId);
  const createService = useCreateService();
  const updateService = useUpdateService();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<ServiceType>("open");
  const [capacity, setCapacity] = useState("");
  const [deadline, setDeadline] = useState("");

  useEffect(() => {
    if (existing) {
      setTitle(existing.title);
      setDescription(existing.description ?? "");
      setType(existing.type);
      setCapacity(existing.capacity != null ? String(existing.capacity) : "");
      setDeadline(existing.deadline ? existing.deadline.slice(0, 16) : "");
    }
  }, [existing]);

  if (!canManage) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>You don’t have permission to {isEditing ? "edit" : "create"} a seva.</Text>
      </View>
    );
  }

  const canSubmit = title.trim().length > 0;
  const isSubmitting = createService.isPending || updateService.isPending;

  const handleSubmit = () => {
    const parsedCapacity = capacity.trim() ? Number.parseInt(capacity, 10) : null;
    if (capacity.trim() && (Number.isNaN(parsedCapacity) || (parsedCapacity ?? 0) < 0)) {
      Alert.alert("Invalid capacity", "Capacity must be a positive whole number, or left blank for no limit.");
      return;
    }

    const input = {
      title: title.trim(),
      description: description.trim() || null,
      type,
      capacity: parsedCapacity,
      deadline: deadline.trim() ? new Date(deadline).toISOString() : null,
    };

    const onError = (error: unknown) => {
      Alert.alert("Couldn't save", error instanceof Error ? error.message : "Please try again.");
    };

    if (isEditing && serviceId) {
      updateService.mutate({ id: serviceId, ...input }, { onSuccess: () => router.back(), onError });
    } else {
      createService.mutate(input, { onSuccess: () => router.back(), onError });
    }
  };

  return (
    <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: isEditing ? "Edit Seva" : "New Seva" }} />

      <Text style={styles.label}>Title</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. Prasadam Distribution"
        placeholderTextColor={colors.neutral[400]}
        value={title}
        onChangeText={setTitle}
      />

      <Text style={styles.label}>Description</Text>
      <TextInput
        style={styles.textArea}
        placeholder="What does this seva involve?"
        placeholderTextColor={colors.neutral[400]}
        value={description}
        onChangeText={setDescription}
        multiline
      />

      <Text style={styles.label}>Status</Text>
      <View style={styles.segmented}>
        <Pressable
          style={[styles.segment, type === "open" && styles.segmentActive]}
          onPress={() => setType("open")}
        >
          <Text style={[styles.segmentText, type === "open" && styles.segmentTextActive]}>Open</Text>
        </Pressable>
        <Pressable
          style={[styles.segment, type === "closed" && styles.segmentActive]}
          onPress={() => setType("closed")}
        >
          <Text style={[styles.segmentText, type === "closed" && styles.segmentTextActive]}>Closed</Text>
        </Pressable>
      </View>

      <Text style={styles.label}>Capacity (optional)</Text>
      <TextInput
        style={styles.input}
        placeholder="Leave blank for no limit"
        placeholderTextColor={colors.neutral[400]}
        value={capacity}
        onChangeText={setCapacity}
        keyboardType="number-pad"
      />
      <Text style={styles.hint}>
        Capacity is a soft limit — once reached, new applicants go to "pending" for admin approval instead
        of being auto-confirmed. It never blocks anyone outright.
      </Text>

      <Text style={styles.label}>Deadline (optional)</Text>
      <TextInput
        style={styles.input}
        placeholder="YYYY-MM-DDTHH:mm — leave blank for none"
        placeholderTextColor={colors.neutral[400]}
        value={deadline}
        onChangeText={setDeadline}
        autoCapitalize="none"
      />
      <Text style={styles.hint}>
        Sets automated reminders at 24h, 12h, 5h, and 1h before this time for every confirmed volunteer
        who hasn't marked their assignment complete.
      </Text>

      <Pressable
        style={({ pressed }) => [
          styles.submitButton,
          (pressed || !canSubmit) && styles.submitButtonDisabled,
        ]}
        onPress={handleSubmit}
        disabled={!canSubmit || isSubmitting}
      >
        <Text style={styles.submitButtonText}>
          {isSubmitting ? "Saving…" : isEditing ? "Save changes" : "Create seva"}
        </Text>
      </Pressable>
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
  textArea: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.md,
    minHeight: 100,
    textAlignVertical: "top",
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
    backgroundColor: colors.card,
  },
  segmentText: {
    ...typography.label,
    color: colors.neutral[500],
  },
  segmentTextActive: {
    color: colors.text,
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
