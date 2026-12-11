import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import type { YoutubeSyncState } from "../types";
import { classesKeys } from "./classes";
import { audioKeys } from "./audio";

export const youtubeSyncKeys = {
  state: ["youtube_sync_state"] as const,
};

export async function fetchYoutubeSyncState(): Promise<YoutubeSyncState | null> {
  const { data, error } = await supabase.from("youtube_sync_state").select("*").eq("id", 1).maybeSingle();
  if (error) throw error;
  return data;
}

/** When the channel was last pulled in — surfaced as the "Updated …" line on the Classes screen. */
export function useYoutubeSyncState() {
  return useQuery({ queryKey: youtubeSyncKeys.state, queryFn: fetchYoutubeSyncState });
}

export interface YoutubeSyncResult {
  ok?: boolean;
  skipped?: boolean;
  videos_added?: number;
  /** Existing synced rows re-filed into a section or renamed on the channel. */
  videos_updated?: number;
  audio_added?: number;
  /** Rows the channel stopped listing this run. */
  videos_removed?: number;
  /** Channel playlists that had no section until this run. */
  sections_added?: number;
  /** Sync-created sections renamed to follow their playlist's new title. */
  sections_renamed?: number;
  /** How many public playlists the channel listed — context for the counts above. */
  playlists_seen?: number;
  /** "New class" pushes that actually went out. 0 on a backfill, by design. */
  pushes_sent?: number;
  /**
   * Set when the removal diff claimed an implausible number of videos had
   * vanished and was refused rather than applied — almost always a
   * transient YouTube failure, not a mass deletion.
   */
  reconciliation_skipped?: string | null;
  error?: string;
}

/**
 * Runs the sync-youtube edge function, then refreshes whatever it changed.
 *
 * This is the *only* thing that starts a sync: there is no cron and nothing
 * runs on screen open, so an admin tapping "Sync now" is how the channel
 * gets pulled in. Because every run is a deliberate tap, `force` is always
 * set — the function's own throttle exists to absorb a double tap, not to
 * ration an automatic trigger that no longer exists.
 *
 * The caller is expected to report the result, including "nothing new". A
 * tap that answers with silence is indistinguishable from one that failed.
 */
export function useSyncYoutube() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke<YoutubeSyncResult>("sync-youtube", {
        body: { force: true },
      });
      if (error) throw error;
      // The function answers 200 with {ok: false} on a YouTube-side failure
      // so the reason survives; invoke() only throws on transport errors.
      if (data && data.ok === false) throw new Error(data.error ?? "The sync failed.");
      return data;
    },
    onSuccess: (data) => {
      // last_run_at moved even on an empty run, and the screen shows it.
      queryClient.invalidateQueries({ queryKey: youtubeSyncKeys.state });

      if (!data || data.skipped) return;
      if (
        (data.videos_added ?? 0) === 0 &&
        (data.videos_updated ?? 0) === 0 &&
        (data.audio_added ?? 0) === 0 &&
        (data.videos_removed ?? 0) === 0 &&
        (data.sections_added ?? 0) === 0 &&
        (data.sections_renamed ?? 0) === 0
      ) {
        // Nothing changed, so nothing to re-fetch — five lists refreshed to
        // learn that would be five wasted round trips.
        return;
      }
      queryClient.invalidateQueries({ queryKey: classesKeys.all });
      queryClient.invalidateQueries({ queryKey: classesKeys.sections });
      queryClient.invalidateQueries({ queryKey: classesKeys.overview });
      queryClient.invalidateQueries({ queryKey: audioKeys.tracks });
      queryClient.invalidateQueries({ queryKey: audioKeys.folders });
    },
  });
}
