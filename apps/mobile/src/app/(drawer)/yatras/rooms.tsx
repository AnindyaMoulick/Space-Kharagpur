import { useMemo, useState } from "react";
import { Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  useAssignRoom,
  useCan,
  useDeleteRoom,
  useSaveRoom,
  useYatraLogistics,
  useYatraRegistrations,
  type YatraRoom,
  type YatraRoomType,
} from "@space-kharagpur/api";
import { colors, spacing, typography } from "@space-kharagpur/ui";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";
import { Button, Input, Label, Segmented } from "../../../components/forms/ui";
import {
  buildPeople,
  dash,
  Empty,
  GENDER_LABEL,
  PersonRow,
  Pill,
  ROOM_TYPE_LABEL,
  SectionTitle,
  SummaryChips,
  useDevoteeMap,
  useSelectedYatra,
  YatraPicker,
  yatraStyles,
  type Person,
} from "../../../components/yatra/shared";
import { confirmDestructive } from "../../../utils/confirm";

function notify(title: string, message: string) {
  if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

const ROOM_TYPES: { value: YatraRoomType; label: string }[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "family", label: "Family" },
];

/** Problems with putting `people` in `room` (shown, never blocking). */
function roomWarnings(room: YatraRoom, occupantCount: number, people: Person[]): string[] {
  const warnings: string[] = [];
  if (occupantCount > room.capacity) warnings.push(`Over capacity: ${occupantCount} people in a room for ${room.capacity}.`);
  if (room.type !== "family") {
    const wrong = people.filter((p) => p.gender && p.gender !== room.type);
    if (wrong.length) {
      warnings.push(`${wrong.map((p) => p.name).join(", ")} ${wrong.length === 1 ? "is" : "are"} not ${ROOM_TYPE_LABEL[room.type].toLowerCase()} — this is a ${ROOM_TYPE_LABEL[room.type]} room.`);
    }
  }
  return warnings;
}

type RoomDraft = { id?: string; room_name: string; place: string; capacity: string; type: YatraRoomType };

export default function RoomsScreen() {
  const refreshControl = usePullToRefresh();
  const canManage = useCan().can("manage_yatras");
  const { yatras, yatraId, setYatraId } = useSelectedYatra();
  const { data: regs } = useYatraRegistrations(yatraId);
  const { data: logistics, isLoading } = useYatraLogistics(yatraId);
  const devoteesById = useDevoteeMap();
  const saveRoom = useSaveRoom();
  const deleteRoom = useDeleteRoom();
  const assign = useAssignRoom();

  const [draft, setDraft] = useState<RoomDraft | null>(null);
  const [assigningRoom, setAssigningRoom] = useState<YatraRoom | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const people = useMemo(
    () => buildPeople(regs?.registrations ?? [], regs?.familyLinks ?? {}, devoteesById),
    [regs, devoteesById],
  );
  const rooms = logistics?.rooms ?? [];
  const roomOf = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of logistics?.assignments ?? []) map.set(a.registration_id, a.room_id);
    return map;
  }, [logistics]);
  const occupants = (roomId: string) => people.filter((p) => roomOf.get(p.id) === roomId);
  const unassigned = people.filter((p) => !roomOf.has(p.id));

  if (!canManage) return <Empty>Only yatra organisers can manage rooms.</Empty>;

  const submitDraft = () => {
    if (!draft || !yatraId) return;
    const capacity = Number.parseInt(draft.capacity, 10);
    if (!draft.room_name.trim() || !(capacity > 0)) return;
    saveRoom.mutate(
      {
        id: draft.id,
        yatra_id: yatraId,
        room_name: draft.room_name.trim(),
        place: draft.place.trim() || null,
        capacity,
        type: draft.type,
      },
      {
        onSuccess: () => setDraft(null),
        onError: (e) => notify("Couldn't save room", e instanceof Error ? e.message : "Please try again."),
      },
    );
  };

  const removeRoom = async () => {
    if (!draft?.id) return;
    const ok = await confirmDestructive("Delete this room?", "Its occupants become unassigned.");
    if (!ok) return;
    deleteRoom.mutate(draft.id, {
      onSuccess: () => setDraft(null),
      onError: (e) => notify("Couldn't delete", e instanceof Error ? e.message : "Please try again."),
    });
  };

  const openAssign = (room: YatraRoom) => {
    setPicked(new Set());
    setAssigningRoom(room);
  };

  const pickedPeople = people.filter((p) => picked.has(p.id));
  const assignWarnings = assigningRoom
    ? roomWarnings(
        assigningRoom,
        occupants(assigningRoom.id).length + pickedPeople.filter((p) => roomOf.get(p.id) !== assigningRoom.id).length,
        pickedPeople,
      )
    : [];

  const confirmAssign = () => {
    if (!assigningRoom || !picked.size) return;
    assign.mutate(
      { registrationIds: [...picked], roomId: assigningRoom.id },
      {
        onSuccess: () => setAssigningRoom(null),
        onError: (e) => notify("Couldn't assign", e instanceof Error ? e.message : "Please try again."),
      },
    );
  };

  const unassign = (p: Person) =>
    assign.mutate(
      { registrationIds: [p.id], roomId: null },
      { onError: (e) => notify("Couldn't remove", e instanceof Error ? e.message : "Please try again.") },
    );

  const totalBeds = rooms.reduce((s, r) => s + r.capacity, 0);
  // Assign list: unassigned first, then people in other rooms (moving them).
  const assignChoices = assigningRoom
    ? [...unassigned, ...people.filter((p) => roomOf.has(p.id) && roomOf.get(p.id) !== assigningRoom.id)]
    : [];

  return (
    <>
      <ScrollView style={yatraStyles.screen} contentContainerStyle={yatraStyles.content} refreshControl={refreshControl}>
        <YatraPicker yatras={yatras} value={yatraId} onChange={setYatraId} />
        <SummaryChips
          items={[
            { label: "Rooms", value: rooms.length },
            { label: "Beds", value: totalBeds },
            { label: "Assigned", value: people.length - unassigned.length, tone: "good" },
            { label: "Unassigned", value: unassigned.length, tone: unassigned.length ? "bad" : undefined },
          ]}
        />
        <Button
          title="+ Add room"
          onPress={() => setDraft({ room_name: "", place: "", capacity: "4", type: "family" })}
          disabled={!yatraId}
        />

        {isLoading ? <Empty>Loading…</Empty> : null}
        {!isLoading && yatraId && !rooms.length ? <Empty>No rooms added yet.</Empty> : null}

        {rooms.map((room) => {
          const list = occupants(room.id);
          const warnings = roomWarnings(room, list.length, list);
          return (
            <View key={room.id} style={yatraStyles.card}>
              <View style={yatraStyles.row}>
                <Text style={[yatraStyles.cardTitle, { flex: 1 }]}>{room.room_name}</Text>
                <Pill label={ROOM_TYPE_LABEL[room.type]} tone="muted" />
              </View>
              <Text style={yatraStyles.muted}>
                {dash(room.place)} · {list.length}/{room.capacity} occupied
              </Text>
              {warnings.map((w) => (
                <Text key={w} style={yatraStyles.warning}>
                  ⚠️ {w}
                </Text>
              ))}
              {list.map((p) => (
                <View key={p.id} style={styles.occupant}>
                  <Text style={[yatraStyles.body, { flex: 1 }]}>
                    {p.name}
                    <Text style={yatraStyles.muted}> {p.gender ? GENDER_LABEL[p.gender] : ""}</Text>
                  </Text>
                  <Pressable onPress={() => unassign(p)} hitSlop={10} accessibilityLabel={`Remove ${p.name} from room`}>
                    <Text style={styles.remove}>Remove</Text>
                  </Pressable>
                </View>
              ))}
              <View style={[yatraStyles.row, { marginTop: spacing.sm }]}>
                <Pressable style={yatraStyles.smallButton} onPress={() => openAssign(room)}>
                  <Text style={yatraStyles.smallButtonText}>+ Add people</Text>
                </Pressable>
                <Pressable
                  style={yatraStyles.smallButton}
                  onPress={() =>
                    setDraft({
                      id: room.id,
                      room_name: room.room_name,
                      place: room.place ?? "",
                      capacity: String(room.capacity),
                      type: room.type,
                    })
                  }
                >
                  <Text style={yatraStyles.smallButtonText}>Edit</Text>
                </Pressable>
              </View>
            </View>
          );
        })}

        {yatraId ? <SectionTitle>Unassigned ({unassigned.length})</SectionTitle> : null}
        {unassigned.map((p) => (
          <PersonRow
            key={p.id}
            person={p}
            detail={`${p.gender ? GENDER_LABEL[p.gender] : dash(null)} · Family: ${p.familyName}`}
          />
        ))}
        {yatraId && !unassigned.length && people.length ? <Empty>Everyone has a room.</Empty> : null}
      </ScrollView>

      {/* Add / edit room */}
      <Modal visible={draft !== null} transparent animationType="slide" onRequestClose={() => setDraft(null)}>
        <Pressable style={yatraStyles.modalBackdrop} onPress={() => setDraft(null)}>
          <Pressable style={yatraStyles.modalSheet} onPress={() => undefined}>
            <ScrollView contentContainerStyle={yatraStyles.modalContent} keyboardShouldPersistTaps="handled">
              <Text style={yatraStyles.cardTitle}>{draft?.id ? "Edit room" : "New room"}</Text>
              <Label>Room name / number</Label>
              <Input
                value={draft?.room_name ?? ""}
                onChangeText={(room_name) => setDraft((d) => (d ? { ...d, room_name } : d))}
                placeholder="e.g. 204"
              />
              <Label>Place / hotel</Label>
              <Input
                value={draft?.place ?? ""}
                onChangeText={(place) => setDraft((d) => (d ? { ...d, place } : d))}
                placeholder="e.g. ISKCON Guest House"
              />
              <Label>Capacity</Label>
              <Input
                value={draft?.capacity ?? ""}
                onChangeText={(capacity) => setDraft((d) => (d ? { ...d, capacity } : d))}
                keyboardType="number-pad"
              />
              <Label>Type</Label>
              <Segmented
                value={draft?.type ?? "family"}
                options={ROOM_TYPES}
                onChange={(type) => setDraft((d) => (d ? { ...d, type } : d))}
              />
              <Button
                title={saveRoom.isPending ? "Saving…" : "Save room"}
                onPress={submitDraft}
                disabled={saveRoom.isPending || !draft?.room_name.trim() || !(Number.parseInt(draft?.capacity ?? "", 10) > 0)}
              />
              {draft?.id ? <Button title="Delete room" variant="danger" onPress={removeRoom} /> : null}
              <Button title="Cancel" variant="outline" onPress={() => setDraft(null)} />
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Assign people */}
      <Modal visible={assigningRoom !== null} transparent animationType="slide" onRequestClose={() => setAssigningRoom(null)}>
        <Pressable style={yatraStyles.modalBackdrop} onPress={() => setAssigningRoom(null)}>
          <Pressable style={[yatraStyles.modalSheet, { height: "85%" }]} onPress={() => undefined}>
            <ScrollView contentContainerStyle={yatraStyles.modalContent}>
              <Text style={yatraStyles.cardTitle}>Add to {assigningRoom?.room_name}</Text>
              <Text style={yatraStyles.muted}>
                {assigningRoom ? `${ROOM_TYPE_LABEL[assigningRoom.type]} room · ${occupants(assigningRoom.id).length}/${assigningRoom.capacity} occupied` : ""}
              </Text>
              {!assignChoices.length ? <Empty>No one left to assign.</Empty> : null}
              {assignChoices.map((p) => {
                const current = roomOf.get(p.id);
                const currentRoom = current ? rooms.find((r) => r.id === current) : undefined;
                return (
                  <PersonRow
                    key={p.id}
                    person={p}
                    selected={picked.has(p.id)}
                    onPress={() =>
                      setPicked((prev) => {
                        const next = new Set(prev);
                        if (next.has(p.id)) next.delete(p.id);
                        else next.add(p.id);
                        return next;
                      })
                    }
                    detail={[
                      p.gender ? GENDER_LABEL[p.gender] : dash(null),
                      `Family: ${p.familyName}`,
                      currentRoom ? `Now in ${currentRoom.room_name}` : "Unassigned",
                    ].join(" · ")}
                    right={picked.has(p.id) ? <Text style={styles.tick}>✓</Text> : null}
                  />
                );
              })}
              {assignWarnings.map((w) => (
                <Text key={w} style={yatraStyles.warning}>
                  ⚠️ {w}
                </Text>
              ))}
              <Button
                title={
                  assign.isPending
                    ? "Saving…"
                    : assignWarnings.length
                      ? `Assign anyway (${picked.size})`
                      : `Assign ${picked.size || ""}`.trim()
                }
                onPress={confirmAssign}
                disabled={!picked.size || assign.isPending}
              />
              <Button title="Cancel" variant="outline" onPress={() => setAssigningRoom(null)} />
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  occupant: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.neutral[100],
    minHeight: 44,
  },
  remove: { ...typography.label, color: colors.semantic.danger },
  tick: { ...typography.h3, color: colors.saffron[600] },
});
