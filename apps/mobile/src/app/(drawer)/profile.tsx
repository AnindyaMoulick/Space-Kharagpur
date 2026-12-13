import { useEffect, useState } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "../../components/keyboard";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { signOut, uploadAvatar, useProfile, useUpdateDevotee, type DevoteeGender } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";

export default function ProfileScreen() {
  const { devotee, isAdmin, isLoading } = useProfile();
  const updateDevotee = useUpdateDevotee();
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState<DevoteeGender | null>(null);

  useEffect(() => {
    if (devotee) {
      setName(devotee.name);
      setAge(devotee.age != null ? String(devotee.age) : "");
      setGender(devotee.gender);
    }
  }, [devotee]);

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch (error) {
      Alert.alert("Couldn't sign out", error instanceof Error ? error.message : "Please try again.");
    }
  };

  const handlePickAvatar = async () => {
    if (!devotee) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Permission needed", "Allow photo library access to set a profile picture.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (result.canceled || !result.assets[0]) return;

    setIsUploadingAvatar(true);
    try {
      const asset = result.assets[0];
      const response = await fetch(asset.uri);
      const blob = await response.blob();
      const url = await uploadAvatar(devotee.id, blob, asset.mimeType ?? "image/jpeg");
      // mutateAsync (not mutate) so a failed devotees update — e.g. the
      // upload succeeding but the row write being rejected — actually
      // throws into this catch instead of failing silently, and so
      // isUploadingAvatar stays true until the photo is fully saved, not
      // just uploaded.
      await updateDevotee.mutateAsync({ id: devotee.id, avatar_url: url });
    } catch (error) {
      Alert.alert("Couldn't update photo", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleSave = () => {
    if (!devotee || !name.trim() || !gender) return;
    const parsedAge = age.trim() ? Number.parseInt(age, 10) : null;
    if (age.trim() && (Number.isNaN(parsedAge) || (parsedAge ?? 0) <= 0)) {
      Alert.alert("Invalid age", "Age must be a positive number, or left blank.");
      return;
    }
    updateDevotee.mutate(
      { id: devotee.id, name: name.trim(), gender, age: parsedAge },
      {
        onSuccess: () => Alert.alert("Saved", "Your profile has been updated."),
        onError: (error) => {
          Alert.alert("Couldn't save", error instanceof Error ? error.message : "Please try again.");
        },
      },
    );
  };

  if (isLoading || !devotee) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>Loading profile…</Text>
      </View>
    );
  }

  const hasChanges =
    name.trim() !== devotee.name ||
    (age.trim() ? Number.parseInt(age, 10) : null) !== devotee.age ||
    gender !== devotee.gender;

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <KeyboardAwareScrollView contentContainerStyle={styles.content}>
        <Pressable style={styles.avatarWrapper} onPress={handlePickAvatar} disabled={isUploadingAvatar}>
          {devotee.avatar_url ? (
            <Image source={{ uri: devotee.avatar_url }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.avatarPlaceholder]}>
              <Text style={styles.avatarPlaceholderText}>
                {devotee.name.trim().charAt(0).toUpperCase() || "?"}
              </Text>
            </View>
          )}
          <Text style={styles.avatarHint}>{isUploadingAvatar ? "Uploading…" : "Tap to change photo"}</Text>
        </Pressable>

        {isAdmin && (
          <View style={styles.adminBadge}>
            <Text style={styles.adminBadgeText}>Admin</Text>
          </View>
        )}

        <Text style={styles.label}>Name</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="Your name"
          placeholderTextColor={colors.neutral[400]}
        />

        <Text style={styles.label}>Age</Text>
        <TextInput
          style={styles.input}
          value={age}
          onChangeText={setAge}
          placeholder="Optional"
          placeholderTextColor={colors.neutral[400]}
          keyboardType="number-pad"
        />

        <Text style={styles.label}>Gender</Text>
        <View style={styles.segmented}>
          <Pressable
            style={[styles.segment, gender === "male" && styles.segmentActive]}
            onPress={() => setGender("male")}
          >
            <Text style={[styles.segmentText, gender === "male" && styles.segmentTextActive]}>
              Male — Prabhu
            </Text>
          </Pressable>
          <Pressable
            style={[styles.segment, gender === "female" && styles.segmentActive]}
            onPress={() => setGender("female")}
          >
            <Text style={[styles.segmentText, gender === "female" && styles.segmentTextActive]}>
              Female — Mataji
            </Text>
          </Pressable>
        </View>

        <Pressable
          style={({ pressed }) => [
            styles.saveButton,
            (pressed || !hasChanges || !name.trim() || !gender) && styles.saveButtonDisabled,
          ]}
          onPress={handleSave}
          disabled={!hasChanges || !name.trim() || !gender || updateDevotee.isPending}
        >
          <Text style={styles.saveButtonText}>{updateDevotee.isPending ? "Saving…" : "Save changes"}</Text>
        </Pressable>

        <View style={styles.divider} />

        <InfoRow label="Email" value={devotee.email} />
        <Text style={styles.emailHint}>
          To change your email, sign up with the new address separately — it's a different login.
        </Text>
        {devotee.mobile ? <InfoRow label="Mobile" value={devotee.mobile} /> : null}
        {devotee.appsheet_id ? <InfoRow label="AppSheet ID" value={devotee.appsheet_id} /> : null}

        <Pressable
          style={({ pressed }) => [styles.signOutButton, pressed && styles.signOutButtonPressed]}
          onPress={handleSignOut}
        >
          <Text style={styles.signOutButtonText}>Sign out</Text>
        </Pressable>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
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
  },
  content: {
    padding: spacing.xl,
    gap: spacing.sm,
    paddingBottom: spacing.huge,
  },
  avatarWrapper: {
    alignItems: "center",
    marginBottom: spacing.lg,
  },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.neutral[200],
  },
  avatarPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
  },
  avatarPlaceholderText: {
    ...typography.h1,
    color: colors.neutral[500],
  },
  avatarHint: {
    ...typography.caption,
    color: colors.saffron[600],
    marginTop: spacing.sm,
  },
  adminBadge: {
    alignSelf: "center",
    backgroundColor: colors.gold[200],
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    marginBottom: spacing.lg,
  },
  adminBadgeText: {
    ...typography.label,
    color: colors.gold[800],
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
  saveButton: {
    marginTop: spacing.xl,
    backgroundColor: colors.saffron[500],
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  saveButtonDisabled: {
    backgroundColor: colors.neutral[300],
  },
  saveButtonText: {
    ...typography.bodyMedium,
    color: colors.card,
  },
  divider: {
    height: 1,
    backgroundColor: colors.neutral[200],
    marginVertical: spacing.xl,
  },
  infoRow: {
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral[200],
    paddingVertical: spacing.sm,
  },
  infoLabel: {
    ...typography.label,
    color: colors.neutral[500],
  },
  infoValue: {
    ...typography.body,
    color: colors.text,
  },
  emailHint: {
    ...typography.caption,
    color: colors.neutral[500],
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
  },
  signOutButton: {
    marginTop: spacing.xxl,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.semantic.danger,
  },
  signOutButtonPressed: {
    backgroundColor: "#FBE7E9",
  },
  signOutButtonText: {
    ...typography.bodyMedium,
    color: colors.semantic.danger,
  },
});
