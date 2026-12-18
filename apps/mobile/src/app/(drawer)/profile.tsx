import { useState } from "react";
import { Alert, Image, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAwareScrollView } from "../../components/keyboard";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import {
  formatAadhaarNumber,
  isValidAadhaarNumber,
  normalizeAadhaarNumber,
  signOut,
  uploadAvatar,
  useDevoteeIdProof,
  useProfile,
  useSaveDevoteeIdProof,
  useUpdateDevotee,
  type DevoteeGender,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { DateField } from "../../components/homeContent/formParts";
import { ageFromDateOfBirth } from "../../utils/dateTime";
import { compressAvatarToWebp } from "../../utils/imageUpload";

function notify(title: string, message: string) {
  if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

function isValidPhoneNumber(value: string): boolean {
  if (!/^[+\d\s()-]{7,20}$/.test(value)) return false;
  const digits = value.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

export default function ProfileScreen() {
  const { devotee, isAdmin, isLoading } = useProfile();
  const updateDevotee = useUpdateDevotee();
  const idProofQuery = useDevoteeIdProof(devotee?.id);
  const saveIdProof = useSaveDevoteeIdProof();

  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const [name, setName] = useState(devotee?.name ?? "");
  const [mobile, setMobile] = useState(devotee?.mobile ?? "");
  const [gender, setGender] = useState<DevoteeGender | null>(devotee?.gender ?? null);
  // Optional; the Yatra lists and reports read them.
  const [dateOfBirth, setDateOfBirth] = useState<string | null>(devotee?.date_of_birth ?? null);
  const [spiritualGuide, setSpiritualGuide] = useState(devotee?.spiritual_guide ?? "");
  const [aadhaar, setAadhaar] = useState("");

  // Sync form fields when the server row loads or changes after a save.
  const [syncedDevotee, setSyncedDevotee] = useState(devotee);
  if (devotee && devotee !== syncedDevotee) {
    setSyncedDevotee(devotee);
    setName(devotee.name);
    setMobile(devotee.mobile ?? "");
    setGender(devotee.gender);
    setDateOfBirth(devotee.date_of_birth ?? null);
    setSpiritualGuide(devotee.spiritual_guide ?? "");
  }

  const savedAadhaar = idProofQuery.data?.aadhaar_number ?? null;
  const [syncedIdProof, setSyncedIdProof] = useState<string | null | undefined>(undefined);
  if (idProofQuery.isSuccess && savedAadhaar !== syncedIdProof) {
    setSyncedIdProof(savedAadhaar);
    setAadhaar(formatAadhaarNumber(savedAadhaar));
  }

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch (error) {
      notify("Couldn't sign out", error instanceof Error ? error.message : "Please try again.");
    }
  };

  const handlePickAvatar = async () => {
    if (!devotee) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      notify("Permission needed", "Allow photo library access to set a profile picture.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    });
    if (result.canceled || !result.assets[0]) return;

    setIsUploadingAvatar(true);
    try {
      const asset = result.assets[0];
      const compressed = await compressAvatarToWebp({
        uri: asset.uri,
        width: asset.width,
        height: asset.height,
      });
      const url = await uploadAvatar(devotee.id, compressed.data, compressed.contentType);
      // mutateAsync (not mutate) so a failed devotees update — e.g. the
      // upload succeeding but the row write being rejected — actually
      // throws into this catch instead of failing silently, and so
      // isUploadingAvatar stays true until the photo is fully saved, not
      // just uploaded.
      await updateDevotee.mutateAsync({ id: devotee.id, avatar_url: url });
    } catch (error) {
      notify("Couldn't update photo", error instanceof Error ? error.message : "Please try again.");
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  if (isLoading || !devotee) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>Loading profile…</Text>
      </View>
    );
  }

  const trimmedName = name.trim();
  const trimmedMobile = mobile.trim();
  const trimmedGuide = spiritualGuide.trim();
  const normalizedAadhaar = normalizeAadhaarNumber(aadhaar);

  const profileChanged =
    trimmedName !== devotee.name ||
    (trimmedMobile || null) !== (devotee.mobile ?? null) ||
    gender !== devotee.gender ||
    dateOfBirth !== (devotee.date_of_birth ?? null) ||
    (trimmedGuide || null) !== (devotee.spiritual_guide ?? null);

  const aadhaarChanged = idProofQuery.isSuccess && (normalizedAadhaar || null) !== savedAadhaar;
  const hasChanges = profileChanged || aadhaarChanged;

  const isSaving = updateDevotee.isPending || saveIdProof.isPending;
  const computedAge = ageFromDateOfBirth(dateOfBirth);

  const handleSave = async () => {
    if (!trimmedName || !gender || !hasChanges || isSaving) return;

    if (trimmedMobile && !isValidPhoneNumber(trimmedMobile)) {
      notify("Invalid phone number", "Enter a valid phone number (7–15 digits), or leave it blank.");
      return;
    }

    if (normalizedAadhaar && !isValidAadhaarNumber(normalizedAadhaar)) {
      notify("Invalid Aadhaar number", "Enter a valid 12-digit Aadhaar card number, or leave it blank.");
      return;
    }

    try {
      if (profileChanged) {
        await updateDevotee.mutateAsync({
          id: devotee.id,
          name: trimmedName,
          mobile: trimmedMobile || null,
          gender,
          date_of_birth: dateOfBirth,
          spiritual_guide: trimmedGuide || null,
        });
      }
      if (aadhaarChanged) {
        await saveIdProof.mutateAsync({
          devoteeId: devotee.id,
          aadhaarNumber: normalizedAadhaar || null,
        });
      }

      notify("Saved", "Your profile has been updated.");
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : typeof error === "object" && error && "message" in error
            ? String((error as { message: unknown }).message)
            : "Please try again.";
      notify("Couldn't save", message);
    }
  };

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

        <Text style={styles.label}>Phone Number</Text>
        <TextInput
          style={styles.input}
          value={mobile}
          onChangeText={setMobile}
          placeholder="Optional (e.g. +91 98765 43210)"
          placeholderTextColor={colors.neutral[400]}
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
        />

        <Text style={styles.label}>Date of Birth</Text>
        <DateField value={dateOfBirth} onChange={setDateOfBirth} placeholder="Optional" clearable yearJump />
        {computedAge != null ? <Text style={styles.fieldHint}>Age: {computedAge} years</Text> : null}

        <Text style={styles.label}>Spiritual Guide</Text>
        <TextInput
          style={styles.input}
          value={spiritualGuide}
          onChangeText={setSpiritualGuide}
          placeholder="Optional"
          placeholderTextColor={colors.neutral[400]}
        />

        <Text style={styles.label}>Aadhaar Card Number</Text>
        <TextInput
          style={styles.input}
          value={aadhaar}
          onChangeText={(text) => setAadhaar(formatAadhaarNumber(text.replace(/\D/g, "").slice(0, 12)))}
          placeholder="Optional (12 digits, e.g. 1234 5678 9012)"
          placeholderTextColor={colors.neutral[400]}
          keyboardType="number-pad"
          maxLength={14}
        />
        <Text style={styles.fieldHint}>
          Private — visible only to you and Yatra organisers for train &amp; room booking.
        </Text>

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
            (pressed || !hasChanges || !trimmedName || !gender || isSaving) && styles.saveButtonDisabled,
          ]}
          onPress={handleSave}
          disabled={!hasChanges || !trimmedName || !gender || isSaving}
        >
          <Text style={styles.saveButtonText}>{isSaving ? "Saving…" : "Save changes"}</Text>
        </Pressable>

        <View style={styles.divider} />

        <InfoRow label="Email" value={devotee.email} />
        <Text style={styles.emailHint}>
          To change your email, sign up with the new address separately — it&apos;s a different login.
        </Text>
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
  fieldHint: {
    ...typography.caption,
    color: colors.neutral[500],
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
