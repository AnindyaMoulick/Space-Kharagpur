import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import type { AudioFolder, AudioTrack } from "../types";

export const audioKeys = {
  folders: ["audio_folders"] as const,
  folder: (id: string) => ["audio_folders", id] as const,
  tracks: ["audio_tracks"] as const,
  track: (id: string) => ["audio_tracks", id] as const,
};

export async function fetchAudioFolders(): Promise<AudioFolder[]> {
  const { data, error } = await supabase.from("audio_folders").select("*").order("name", { ascending: true });
  if (error) throw error;
  return data;
}

export function useAudioFolders() {
  return useQuery({ queryKey: audioKeys.folders, queryFn: fetchAudioFolders });
}

export async function fetchAudioFolderById(id: string): Promise<AudioFolder> {
  const { data, error } = await supabase.from("audio_folders").select("*").eq("id", id).single();
  if (error) throw error;
  return data;
}

export function useAudioFolder(id: string | undefined) {
  return useQuery({
    queryKey: audioKeys.folder(id ?? ""),
    queryFn: () => fetchAudioFolderById(id as string),
    enabled: Boolean(id),
  });
}

/**
 * All tracks, across every folder plus ungrouped ones — same
 * fetch-everything-then-filter-client-side pattern as classes/services. A
 * screen wanting just one folder's tracks (or just the ungrouped ones)
 * filters this list by `folder_id`.
 */
export async function fetchAudioTracks(): Promise<AudioTrack[]> {
  const { data, error } = await supabase
    .from("audio_tracks")
    .select("*")
    .eq("hidden", false)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export function useAudioTracks() {
  return useQuery({ queryKey: audioKeys.tracks, queryFn: fetchAudioTracks });
}

export async function fetchAudioTrackById(id: string): Promise<AudioTrack> {
  const { data, error } = await supabase.from("audio_tracks").select("*").eq("id", id).single();
  if (error) throw error;
  return data;
}

export function useAudioTrack(id: string | undefined) {
  return useQuery({
    queryKey: audioKeys.track(id ?? ""),
    queryFn: () => fetchAudioTrackById(id as string),
    enabled: Boolean(id),
  });
}

/** The playable URL for a track — the `audio` bucket is public, so this is a plain URL, no signing needed. */
export function getAudioPublicUrl(storagePath: string): string {
  const { data } = supabase.storage.from("audio").getPublicUrl(storagePath);
  return data.publicUrl;
}

/**
 * A synced track has no file in the bucket — it streams from YouTube — so
 * it can't go through expo-audio like an uploaded one. Screens use this to
 * decide between inline playback and pushing to the YouTube player screen.
 */
export function isYoutubeTrack(track: AudioTrack): boolean {
  return track.source === "youtube" && track.youtube_id !== null;
}

/** Admin-only (audio_folders_insert RLS is `is_admin()`). */
export function useCreateAudioFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => {
      const { data, error } = await supabase.from("audio_folders").insert({ name }).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: audioKeys.folders });
    },
  });
}

/**
 * Admin-only. Deleting a folder doesn't delete the audio inside it —
 * `audio_tracks.folder_id` is `on delete set null`, so its tracks just
 * become ungrouped.
 */
export function useDeleteAudioFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("audio_folders").delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: audioKeys.folders });
      queryClient.invalidateQueries({ queryKey: audioKeys.tracks });
    },
  });
}

/**
 * Admin-only. Uploads the file to the `audio` storage bucket at a fresh,
 * timestamp-prefixed path (so two uploads with the same filename never
 * collide), then inserts the audio_tracks row pointing at it.
 */
export function useCreateAudioTrack() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      title: string;
      folderId: string | null;
      file: Blob;
      contentType: string;
      fileName: string;
    }) => {
      const safeName = input.fileName.replace(/[^a-zA-Z0-9.\-_]/g, "_") || "audio";
      const path = `${Date.now()}-${safeName}`;
      const { error: uploadError } = await supabase.storage
        .from("audio")
        .upload(path, input.file, { contentType: input.contentType });
      if (uploadError) throw uploadError;

      const { data, error } = await supabase
        .from("audio_tracks")
        .insert({ title: input.title, folder_id: input.folderId, storage_path: path })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: audioKeys.tracks });
    },
  });
}

/**
 * Admin-only. An uploaded track is really deleted, removing the storage
 * object first on a best-effort basis (a storage hiccup shouldn't block
 * deleting the row the admin actually asked to delete — an orphaned file
 * is a much smaller problem than a delete button that silently does
 * nothing). A synced track is hidden instead, for the same reason as
 * classes: the video is still in the YouTube playlist, so a real delete
 * would just come back on the next sync.
 */
export function useDeleteAudioTrack() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (track: AudioTrack) => {
      if (isYoutubeTrack(track)) {
        const { error } = await supabase.from("audio_tracks").update({ hidden: true }).eq("id", track.id);
        if (error) throw error;
        return track.id;
      }

      if (track.storage_path) {
        try {
          await supabase.storage.from("audio").remove([track.storage_path]);
        } catch {
          // best-effort cleanup only — the row delete below is what matters
        }
      }
      const { error } = await supabase.from("audio_tracks").delete().eq("id", track.id);
      if (error) throw error;
      return track.id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: audioKeys.tracks });
    },
  });
}
