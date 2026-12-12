import { useState } from "react";
import { Alert } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import {
  useDeleteEvent,
  useEvent,
  useSaveEvent,
  type AppEvent,
  type EventLocationType,
  type EventStatus,
  useCan,
} from "@space-kharagpur/api";
import { KeyboardAwareScrollView } from "../../../components/keyboard";
import { Button, Centered, Hint, Input, Label, Segmented, SwitchRow, formStyles } from "../../../components/forms/ui";
import { EVENT_STATUS_OPTIONS, LOCATION_OPTIONS } from "../../../constants/forms";
import { fromLocalInput, nextHourPlus, toLocalInput } from "../../../utils/dateTime";

export default function EditEventScreen() {
  const { eventId } = useLocalSearchParams<{ eventId?: string }>();
  const canManage = useCan().can("manage_events");
  const { data: existing } = useEvent(eventId);

  if (!canManage) return <Centered>You don’t have permission to create or edit events.</Centered>;
  if (eventId && !existing) return <Centered>Loading…</Centered>;
  // Keyed so the editor starts fresh from the loaded event, once.
  return <EventEditor key={existing?.id ?? "new"} eventId={eventId} existing={existing} />;
}

function EventEditor({ eventId, existing }: { eventId?: string; existing?: AppEvent }) {
  const isEditing = Boolean(eventId);
  const saveEvent = useSaveEvent();
  const deleteEvent = useDeleteEvent();

  const [name, setName] = useState(existing?.name ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [locationType, setLocationType] = useState<EventLocationType>(existing?.location_type ?? "physical");
  const [venue, setVenue] = useState(existing?.venue ?? "");
  // New events start at the next whole hour and run 3 hours, instead of
  // start = end = now (one of the old app's problems).
  const [startsAt, setStartsAt] = useState(() => toLocalInput(existing?.starts_at ?? nextHourPlus(0)));
  const [endsAt, setEndsAt] = useState(() => toLocalInput(existing?.ends_at ?? nextHourPlus(3)));
  const [capacity, setCapacity] = useState(existing?.capacity != null ? String(existing.capacity) : "");
  const [charge, setCharge] = useState(existing?.reg_charge ? String(existing.reg_charge) : "");
  const [status, setStatus] = useState<EventStatus>(existing?.status ?? "draft");
  const [hidden, setHidden] = useState(existing?.is_hidden ?? false);

  const handleSave = () => {
    const start = fromLocalInput(startsAt);
    const end = fromLocalInput(endsAt);
    if (!start || !end) {
      Alert.alert("Check the dates", "Enter start and end as YYYY-MM-DD HH:mm, for example 2026-04-06 17:30.");
      return;
    }
    if (new Date(end) <= new Date(start)) {
      Alert.alert("Check the dates", "The end time must be after the start time.");
      return;
    }
    const cap = capacity.trim() ? Number.parseInt(capacity, 10) : null;
    if (cap !== null && (!Number.isFinite(cap) || cap <= 0)) {
      Alert.alert("Check capacity", "Capacity must be a whole number above 0, or blank for no limit.");
      return;
    }
    const fee = charge.trim() ? Number(charge) : 0;
    if (!Number.isFinite(fee) || fee < 0) {
      Alert.alert("Check the charge", "Registration charge must be 0 or more.");
      return;
    }

    saveEvent.mutate(
      {
        id: eventId,
        name: name.trim(),
        description: description.trim() || null,
        location_type: locationType,
        venue: venue.trim() || null,
        starts_at: start,
        ends_at: end,
        capacity: cap,
        reg_charge: fee,
        status,
        is_hidden: hidden,
      },
      {
        onSuccess: (saved) => {
          if (isEditing) router.back();
          else router.replace(`/events/${saved.id}`);
        },
        onError: (error) => Alert.alert("Couldn't save", error instanceof Error ? error.message : "Please try again."),
      },
    );
  };

  const handleDelete = () => {
    if (!eventId) return;
    Alert.alert(
      "Delete this event?",
      "This permanently deletes the event and all of its forms, registrations, check-ins, volunteers and feedback. To keep the records but remove it from lists, use “Hide” instead.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () =>
            deleteEvent.mutate(eventId, {
              onSuccess: () => router.replace("/events"),
              onError: (error) => Alert.alert("Couldn't delete", error instanceof Error ? error.message : ""),
            }),
        },
      ],
    );
  };

  return (
    <KeyboardAwareScrollView style={formStyles.screen} contentContainerStyle={formStyles.content}>
      <Stack.Screen options={{ title: isEditing ? "Edit Event" : "New Event" }} />

      <Label>Event name</Label>
      <Input value={name} onChangeText={setName} placeholder="e.g. Ram Navami 2027" />

      <Label>Description</Label>
      <Input value={description} onChangeText={setDescription} placeholder="Optional" multiline />

      <Label>Status</Label>
      <Segmented value={status} options={EVENT_STATUS_OPTIONS} onChange={setStatus} />
      <Hint>Public forms only accept responses while the event is Published.</Hint>

      <Label>Starts</Label>
      <Input value={startsAt} onChangeText={setStartsAt} placeholder="YYYY-MM-DD HH:mm" autoCapitalize="none" />
      <Label>Ends</Label>
      <Input value={endsAt} onChangeText={setEndsAt} placeholder="YYYY-MM-DD HH:mm" autoCapitalize="none" />

      <Label>Location type</Label>
      <Segmented value={locationType} options={LOCATION_OPTIONS} onChange={setLocationType} />
      <Label>Venue</Label>
      <Input value={venue} onChangeText={setVenue} placeholder={locationType === "virtual" ? "Meeting link" : "e.g. Temple hall"} />

      <Label>Capacity</Label>
      <Input value={capacity} onChangeText={setCapacity} placeholder="Blank = no limit" keyboardType="number-pad" />
      <Label>Registration charge (₹)</Label>
      <Input value={charge} onChangeText={setCharge} placeholder="0" keyboardType="decimal-pad" />

      <SwitchRow
        label="Hide this event"
        hint="Removes it from every event list (use for test or old events). Its records stay."
        value={hidden}
        onChange={setHidden}
      />

      <Button
        title={saveEvent.isPending ? "Saving…" : isEditing ? "Save changes" : "Create event"}
        onPress={handleSave}
        disabled={!name.trim() || saveEvent.isPending}
      />
      {isEditing && <Button title="Delete event" variant="danger" onPress={handleDelete} disabled={deleteEvent.isPending} />}
    </KeyboardAwareScrollView>
  );
}
