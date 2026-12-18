import { useState } from "react";
import { Alert, Platform, Text } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCan, useDeleteYatra, useSaveYatra, useYatras, type Yatra, type YatraStatus } from "@space-kharagpur/api";
import { KeyboardAwareScrollView } from "../../../components/keyboard";
import { Button, Hint, Input, Label, Segmented } from "../../../components/forms/ui";
import { DateField } from "../../../components/homeContent/formParts";
import { Empty, yatraStyles } from "../../../components/yatra/shared";
import { confirmDestructive } from "../../../utils/confirm";

const STATUS_OPTIONS: { value: YatraStatus; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
  { value: "completed", label: "Completed" },
];

function notify(title: string, message: string) {
  if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

export default function EditYatraScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const canManage = useCan().can("manage_yatras");
  const { data: yatras, isLoading } = useYatras();
  const existing = id ? yatras?.find((y) => y.id === id) : undefined;

  if (!canManage) return <Empty>Only yatra organisers can edit yatras.</Empty>;
  if (id && !existing) return <Empty>{isLoading ? "Loading…" : "This yatra no longer exists."}</Empty>;
  return <YatraForm key={existing?.id ?? "new"} existing={existing} />;
}

function YatraForm({ existing }: { existing: Yatra | undefined }) {
  const save = useSaveYatra();
  const remove = useDeleteYatra();

  const [name, setName] = useState(existing?.name ?? "");
  const [place, setPlace] = useState(existing?.place ?? "");
  const [startDate, setStartDate] = useState<string | null>(existing?.start_date ?? null);
  const [endDate, setEndDate] = useState<string | null>(existing?.end_date ?? null);
  const [fee, setFee] = useState(existing?.fee_per_person ? String(existing.fee_per_person) : "");
  const [status, setStatus] = useState<YatraStatus>(existing?.status ?? "open");
  const [notes, setNotes] = useState(existing?.notes ?? "");

  const feeNumber = fee.trim() ? Number(fee.replace(/,/g, "")) : 0;
  const datesInvalid = Boolean(startDate && endDate && endDate < startDate);
  const valid = name.trim() && !Number.isNaN(feeNumber) && feeNumber >= 0 && !datesInvalid;

  const handleSave = () => {
    if (!valid) return;
    save.mutate(
      {
        id: existing?.id,
        name: name.trim(),
        place: place.trim() || null,
        start_date: startDate,
        end_date: endDate,
        fee_per_person: feeNumber,
        status,
        notes: notes.trim() || null,
      },
      {
        onSuccess: () => router.back(),
        onError: (e) => notify("Couldn't save", e instanceof Error ? e.message : "Please try again."),
      },
    );
  };

  const handleDelete = async () => {
    if (!existing) return;
    const ok = await confirmDestructive(
      "Delete this yatra?",
      "Its registrations, payments, rooms and tickets are deleted too. This can't be undone.",
    );
    if (!ok) return;
    remove.mutate(existing.id, {
      onSuccess: () => router.back(),
      onError: (e) => notify("Couldn't delete", e instanceof Error ? e.message : "Please try again."),
    });
  };

  return (
    <>
      <Stack.Screen options={{ title: existing ? "Edit Yatra" : "New Yatra" }} />
      <KeyboardAwareScrollView style={yatraStyles.screen} contentContainerStyle={yatraStyles.content}>
        <Label>Name</Label>
        <Input value={name} onChangeText={setName} placeholder="e.g. Mayapur Yatra 2027" />

        <Label>Place</Label>
        <Input value={place} onChangeText={setPlace} placeholder="e.g. Sridham Mayapur" />

        <Label>Start date</Label>
        <DateField value={startDate} onChange={setStartDate} clearable />

        <Label>End date</Label>
        <DateField value={endDate} onChange={setEndDate} clearable />
        {datesInvalid ? <Text style={yatraStyles.warning}>End date is before the start date.</Text> : null}

        <Label>Fee per person (₹)</Label>
        <Input value={fee} onChangeText={setFee} placeholder="0" keyboardType="decimal-pad" />
        <Hint>New registrations start with this amount due. Changing it later doesn{"\u2019"}t change existing ones.</Hint>

        <Label>Registration</Label>
        <Segmented value={status} options={STATUS_OPTIONS} onChange={setStatus} />
        <Hint>Open: devotees can register. Closed: only organisers can add people. Completed: the yatra is over.</Hint>

        <Label>Notes</Label>
        <Input value={notes} onChangeText={setNotes} placeholder="Optional" multiline />

        <Button title={save.isPending ? "Saving…" : "Save"} onPress={handleSave} disabled={!valid || save.isPending} />
        {existing ? (
          <Button title="Delete yatra" variant="danger" onPress={handleDelete} disabled={remove.isPending} />
        ) : null}
      </KeyboardAwareScrollView>
    </>
  );
}
