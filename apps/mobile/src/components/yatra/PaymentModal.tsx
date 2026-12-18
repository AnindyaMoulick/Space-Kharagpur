import { useState } from "react";
import { Alert, Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useCancelRegistration, useUpdatePayment, type PaymentMode } from "@space-kharagpur/api";
import { Button, Hint, Input, Label, Segmented } from "../forms/ui";
import { dash, rupees, yatraStyles, type Person } from "./shared";
import { confirmDestructive } from "../../utils/confirm";

function notify(title: string, message: string) {
  if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

const MODES: { value: PaymentMode; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "upi", label: "UPI" },
  { value: "other", label: "Other" },
];

/** Organiser: edit one person's payment, or remove their registration. */
export function PaymentModal({ person, onClose }: { person: Person | null; onClose: () => void }) {
  return (
    <Modal visible={person !== null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={yatraStyles.modalBackdrop} onPress={onClose}>
        <Pressable style={yatraStyles.modalSheet} onPress={() => undefined}>
          {person ? <PaymentForm key={person.id} person={person} onClose={onClose} /> : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function PaymentForm({ person, onClose }: { person: Person; onClose: () => void }) {
  const update = useUpdatePayment();
  const cancel = useCancelRegistration();
  const [due, setDue] = useState(String(person.registration.amount_due));
  const [paid, setPaid] = useState(String(person.registration.amount_paid));
  const [mode, setMode] = useState<PaymentMode | null>(person.registration.payment_mode);

  const dueN = Number(due || 0);
  const paidN = Number(paid || 0);
  const valid = !Number.isNaN(dueN) && !Number.isNaN(paidN) && dueN >= 0 && paidN >= 0;
  const status = paidN >= dueN ? "Paid" : paidN > 0 ? "Partial" : "Pending";

  const save = () => {
    if (!valid) return;
    update.mutate(
      { id: person.id, amount_due: dueN, amount_paid: paidN, payment_mode: paidN > 0 ? (mode ?? "cash") : mode },
      {
        onSuccess: onClose,
        onError: (e) => notify("Couldn't save", e instanceof Error ? e.message : "Please try again."),
      },
    );
  };

  const remove = async () => {
    const ok = await confirmDestructive(
      `Remove ${person.name}?`,
      "Their registration, room and seat for this yatra are deleted.",
      "Remove",
    );
    if (!ok) return;
    cancel.mutate(person.id, {
      onSuccess: onClose,
      onError: (e) => notify("Couldn't remove", e instanceof Error ? e.message : "Please try again."),
    });
  };

  return (
          <ScrollView contentContainerStyle={yatraStyles.modalContent} keyboardShouldPersistTaps="handled">
            <Text style={yatraStyles.cardTitle}>{person.name}</Text>
            <Text style={yatraStyles.muted}>
              Family: {dash(person.familyName)} · Mobile: {dash(person.mobile)}
            </Text>

            <Label>Amount due (₹)</Label>
            <Input value={due} onChangeText={setDue} keyboardType="decimal-pad" />
            <Label>Amount paid (₹)</Label>
            <Input value={paid} onChangeText={setPaid} keyboardType="decimal-pad" />
            <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
              <Pressable style={yatraStyles.smallButton} onPress={() => setPaid(due)}>
                <Text style={yatraStyles.smallButtonText}>Paid in full</Text>
              </Pressable>
              <Pressable style={yatraStyles.smallButton} onPress={() => setPaid("0")}>
                <Text style={yatraStyles.smallButtonText}>Nothing paid</Text>
              </Pressable>
            </View>
            <Label>Mode</Label>
            <Segmented value={(mode ?? "") as PaymentMode} options={MODES} onChange={setMode} />
            <Hint>
              Status: {valid ? status : "—"}
              {valid && dueN - paidN > 0 ? ` · ${rupees(dueN - paidN)} still due` : ""}
            </Hint>

            <Button title={update.isPending ? "Saving…" : "Save payment"} onPress={save} disabled={!valid || update.isPending} />
            <Button title="Remove registration" variant="danger" onPress={remove} disabled={cancel.isPending} />
          </ScrollView>
  );
}
