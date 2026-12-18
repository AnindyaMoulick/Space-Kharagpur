import { useMemo, useState } from "react";
import { Alert, Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import {
  formatAadhaarNumber,
  isValidAadhaarNumber,
  normalizeAadhaarNumber,
  safeDevoteeName,
  useCan,
  useDeleteFamilyLink,
  useFamilyLinks,
  useProfile,
  useSaveFamilyLink,
  type DevoteeGender,
  type FamilyLink,
} from "@space-kharagpur/api";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";
import { Button, Hint, Input, Label, Segmented } from "../../../components/forms/ui";
import { DateField } from "../../../components/homeContent/formParts";
import { DevoteePickerModal } from "../../../components/yatra/DevoteePickerModal";
import {
  ageFrom,
  dash,
  Empty,
  GENDER_LABEL,
  PersonRow,
  useDevoteeMap,
  yatraStyles,
} from "../../../components/yatra/shared";
import { confirmDestructive } from "../../../utils/confirm";

function notify(title: string, message: string) {
  if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

const GENDERS: { value: DevoteeGender; label: string }[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
];

/**
 * Your family, for registering everyone in one go. `?userId=` lets a
 * yatra organiser manage another devotee's family.
 */
export default function FamilyScreen() {
  const refreshControl = usePullToRefresh();
  const params = useLocalSearchParams<{ userId?: string }>();
  const { devotee: me } = useProfile();
  const canManage = useCan().can("manage_yatras");
  const userId = canManage && params.userId ? params.userId : me?.id;
  const devoteesById = useDevoteeMap();
  const owner = userId ? devoteesById.get(userId) : undefined;
  const { data: links, isLoading } = useFamilyLinks(userId);
  const save = useSaveFamilyLink();
  const remove = useDeleteFamilyLink();

  const [picking, setPicking] = useState(false);
  const [pendingDevoteeId, setPendingDevoteeId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Partial<FamilyLink> | null>(null);

  const linkedIds = useMemo(
    () => new Set([userId ?? "", ...(links ?? []).map((l) => l.member_devotee_id ?? "")]),
    [links, userId],
  );

  const isOther = Boolean(userId && me && userId !== me.id);

  const describe = (link: FamilyLink) => {
    const d = link.member_devotee_id ? devoteesById.get(link.member_devotee_id) : undefined;
    const name = d ? safeDevoteeName(d) : dash(link.name);
    const gender = d?.gender ?? link.gender;
    const dob = d?.date_of_birth ?? link.date_of_birth;
    const age = ageFrom(dob);
    const detail = [
      dash(link.relation),
      gender ? GENDER_LABEL[gender] : null,
      age != null ? `${age} yrs` : null,
      d ? "App user" : "Family member",
    ]
      .filter(Boolean)
      .join(" · ");
    return { name, avatarUrl: d?.avatar_url ?? null, detail };
  };

  const handleRemove = async (link: FamilyLink) => {
    const ok = await confirmDestructive("Remove from family?", "They stay in the app; only the family link goes.", "Remove");
    if (!ok) return;
    remove.mutate(link.id, {
      onError: (e) => notify("Couldn't remove", e instanceof Error ? e.message : "Please try again."),
    });
  };

  const saveEditing = () => {
    if (!editing || !userId) return;
    if (!editing.member_devotee_id && !editing.name?.trim()) return;
    const normalizedAadhaar = editing.member_devotee_id ? "" : normalizeAadhaarNumber(editing.aadhaar_number ?? "");
    if (normalizedAadhaar && !isValidAadhaarNumber(normalizedAadhaar)) {
      notify("Invalid Aadhaar number", "Enter a valid 12-digit Aadhaar card number, or leave it blank.");
      return;
    }
    save.mutate(
      {
        id: editing.id,
        user_id: userId,
        member_devotee_id: editing.member_devotee_id ?? null,
        name: editing.member_devotee_id ? null : (editing.name?.trim() ?? null),
        gender: editing.member_devotee_id ? null : (editing.gender ?? null),
        date_of_birth: editing.member_devotee_id ? null : (editing.date_of_birth ?? null),
        relation: editing.relation?.trim() || null,
        aadhaar_number: editing.member_devotee_id ? null : (normalizedAadhaar || null),
      },
      {
        onSuccess: () => setEditing(null),
        onError: (e) => notify("Couldn't save", e instanceof Error ? e.message : "Please try again."),
      },
    );
  };

  const pendingDevotee = pendingDevoteeId ? devoteesById.get(pendingDevoteeId) : undefined;

  return (
    <>
      <Stack.Screen options={{ title: isOther && owner ? `${safeDevoteeName(owner)}'s Family` : "My Family" }} />
      <ScrollView style={yatraStyles.screen} contentContainerStyle={yatraStyles.content} refreshControl={refreshControl}>
        <Text style={yatraStyles.muted}>
          Family members you add here can be registered for a yatra together with you in one go.
        </Text>

        {isLoading ? <Empty>Loading…</Empty> : null}
        {!isLoading && !links?.length ? <Empty>No family members yet.</Empty> : null}

        {(links ?? []).map((link) => {
          const info = describe(link);
          return (
            <PersonRow
              key={link.id}
              person={info}
              detail={info.detail}
              onPress={() => setEditing(link)}
              right={
                <Pressable onPress={() => handleRemove(link)} hitSlop={10} style={yatraStyles.smallButton}>
                  <Text style={yatraStyles.smallButtonText}>Remove</Text>
                </Pressable>
              }
            />
          );
        })}

        <Button title="Link an existing devotee" onPress={() => setPicking(true)} />
        <Button
          title="Add a family member"
          variant="outline"
          onPress={() => setEditing({ name: "", gender: null, date_of_birth: null, relation: "" })}
        />
        <Hint>Use {"\u201C"}Add a family member{"\u201D"} for someone without the app, such as a child or parent.</Hint>
      </ScrollView>

      <DevoteePickerModal
        visible={picking}
        title="Link a devotee"
        excludeIds={linkedIds}
        onClose={() => setPicking(false)}
        onPick={(d) => {
          setPicking(false);
          setPendingDevoteeId(d.id);
          setEditing({ member_devotee_id: d.id, relation: "" });
        }}
      />

      <Modal visible={editing !== null} transparent animationType="slide" onRequestClose={() => setEditing(null)}>
        <Pressable style={yatraStyles.modalBackdrop} onPress={() => setEditing(null)}>
          <Pressable style={yatraStyles.modalSheet} onPress={() => undefined}>
            <ScrollView contentContainerStyle={yatraStyles.modalContent} keyboardShouldPersistTaps="handled">
              <Text style={yatraStyles.cardTitle}>
                {editing?.member_devotee_id
                  ? safeDevoteeName(devoteesById.get(editing.member_devotee_id) ?? pendingDevotee ?? { name: "Devotee" })
                  : editing?.id
                    ? "Edit family member"
                    : "New family member"}
              </Text>

              {!editing?.member_devotee_id ? (
                <>
                  <Label>Name</Label>
                  <Input
                    value={editing?.name ?? ""}
                    onChangeText={(name) => setEditing((e) => ({ ...e, name }))}
                    placeholder="Full name"
                  />
                  <Label>Gender</Label>
                  <Segmented
                    value={(editing?.gender ?? "") as DevoteeGender}
                    options={GENDERS}
                    onChange={(gender) => setEditing((e) => ({ ...e, gender }))}
                  />
                  <Label>Date of birth</Label>
                  <DateField
                    value={editing?.date_of_birth ?? null}
                    onChange={(date_of_birth) => setEditing((e) => ({ ...e, date_of_birth }))}
                    placeholder="Optional"
                    clearable
                    yearJump
                  />
                  <Label>Aadhaar Card Number</Label>
                  <Input
                    value={formatAadhaarNumber(editing?.aadhaar_number)}
                    onChangeText={(text) =>
                      setEditing((e) => ({ ...e, aadhaar_number: text.replace(/\D/g, "").slice(0, 12) }))
                    }
                    placeholder="Optional (12 digits)"
                    keyboardType="number-pad"
                    maxLength={14}
                  />
                </>
              ) : null}

              <Label>Relation</Label>
              <Input
                value={editing?.relation ?? ""}
                onChangeText={(relation) => setEditing((e) => ({ ...e, relation }))}
                placeholder="e.g. Wife, Son, Mother"
              />

              <View style={{ height: 8 }} />
              <Button
                title={save.isPending ? "Saving…" : "Save"}
                onPress={saveEditing}
                disabled={save.isPending || (!editing?.member_devotee_id && !editing?.name?.trim())}
              />
              <Button title="Cancel" variant="outline" onPress={() => setEditing(null)} />
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
