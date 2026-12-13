import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import type { PushPlatform } from "../types";

/** This device's token, once registered — so sign-out can remove it. */
let thisDeviceToken: string | null = null;

/**
 * Removes this device's token from the signed-in devotee before sign-out,
 * so the phone stops getting their notifications (and the next person to
 * sign in on it can register it as theirs). Best-effort: never blocks
 * sign-out.
 */
export async function forgetThisDevicePushToken() {
  if (!thisDeviceToken) return;
  const token = thisDeviceToken;
  thisDeviceToken = null;
  try {
    await supabase.from("device_push_tokens").delete().eq("expo_push_token", token);
  } catch {
    // Offline: the server prunes it later or the next sign-in takes it over.
  }
}

/**
 * Registers (or re-registers) this device's Expo push token against the
 * signed-in devotee. `expo_push_token` is globally unique, so re-running
 * this on every app foreground/login is cheap and idempotent — same device
 * just upserts onto its existing row, including moving to a different
 * devotee's account (shared/reset device). Called from
 * usePushNotifications() (apps/mobile/src/hooks/), not directly from screens.
 */
export function useRegisterPushToken() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { devoteeId: string; expoPushToken: string; platform: PushPlatform }) => {
      const { error } = await supabase.from("device_push_tokens").upsert(
        {
          devotee_id: input.devoteeId,
          expo_push_token: input.expoPushToken,
          platform: input.platform,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "expo_push_token" },
      );
      if (error) throw error;
      thisDeviceToken = input.expoPushToken;
    },
    onSuccess: (_data, input) => {
      queryClient.invalidateQueries({ queryKey: ["device_push_tokens", input.devoteeId] });
    },
  });
}

/**
 * Flips devotees.darshan_notifications_enabled — the one preference gating
 * whether send-darshan-push includes this devotee at all. Reuses
 * useUpdateDevotee's underlying table but is a separate mutation (rather
 * than exporting useUpdateDevotee itself for this) so the notification
 * settings screen doesn't need to import the full devotee-profile-edit
 * surface for a single boolean toggle.
 */
export function useSetDarshanNotificationsEnabled() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { devoteeId: string; enabled: boolean }) => {
      const { error } = await supabase
        .from("devotees")
        .update({ darshan_notifications_enabled: input.enabled })
        .eq("id", input.devoteeId);
      if (error) throw error;
    },
    onSuccess: (_data, input) => {
      queryClient.invalidateQueries({ queryKey: ["devotees", input.devoteeId] });
    },
  });
}

/**
 * The same, for devotees.class_notifications_enabled — what decides whether
 * sync-youtube's "new class" push includes this devotee. Separate from the
 * darshan toggle on purpose: someone may well want one and not the other.
 */
export function useSetClassNotificationsEnabled() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { devoteeId: string; enabled: boolean }) => {
      const { error } = await supabase
        .from("devotees")
        .update({ class_notifications_enabled: input.enabled })
        .eq("id", input.devoteeId);
      if (error) throw error;
    },
    onSuccess: (_data, input) => {
      queryClient.invalidateQueries({ queryKey: ["devotees", input.devoteeId] });
    },
  });
}
