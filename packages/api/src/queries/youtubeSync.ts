import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import { classesKeys } from "./classes";
import type { YoutubeSyncState } from "../types";

export const youtubeSyncKeys = {
  state: ["youtube_sync_state"] as const,
};

export async function fetchYoutubeSyncState(): Promise<YoutubeSyncState | null> {
  const { data, error } = await supabase
    .from("youtube_sync_state")
    .select("*")
    .eq("id", true)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * Readable by any signed-in devotee, but only rendered for admins — a
 * broken sync is an admin's problem, and a devotee seeing "last sync
 * failed" would just be noise. maybeSingle rather than single so a project
 * that has the app deployed but not yet migrated shows "not configured"
 * instead of erroring the whole screen.
 */
export function useYoutubeSyncState() {
  return useQuery({ queryKey: youtubeSyncKeys.state, queryFn: fetchYoutubeSyncState });
}

/**
 * Admin "Sync now" — the scheduled job already runs every 15 minutes, so
 * this is for the impatient case right after publishing, and for checking
 * the configuration works without waiting a quarter of an hour to find
 * out. The edge function authorises the caller itself (service role, or
 * an admin's own JWT via is_admin()), so a normal devotee calling this
 * gets a 403 from the function rather than being stopped only by the UI.
 */
export function useTriggerYoutubeSync() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("sync-youtube-classes", { body: {} });
      if (error) throw error;
      return data as { status: string; scanned: number; inserted: number; message?: string };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: classesKeys.all });
      queryClient.invalidateQueries({ queryKey: youtubeSyncKeys.state });
    },
  });
}

/** Admin-only: retarget the channel, or change how video and audio are told apart. */
export function useUpdateYoutubeSyncState() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      input: Partial<Pick<YoutubeSyncState, "channel_id" | "audio_title_pattern" | "sync_since">>,
    ) => {
      const { data, error } = await supabase
        .from("youtube_sync_state")
        .update(input)
        .eq("id", true)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: youtubeSyncKeys.state });
    },
  });
}
