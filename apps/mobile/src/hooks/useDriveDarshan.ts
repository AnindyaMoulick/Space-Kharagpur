import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { DRIVE_DARSHAN, isDriveDarshanConfigured } from "../constants/driveDarshan";
import {
  fetchDriveAvailableDates,
  fetchDriveDarshanByDate,
  fetchDriveFestivalFolders,
  fetchDriveFolderCover,
  fetchDriveFolderPhotos,
  fetchLatestDarshanDay,
  toDarshanPhoto,
  toDrivePhotoFromId,
  type DarshanDay,
  type DarshanPhoto,
} from "../utils/driveDarshan";

export const DRIVE_DARSHAN_KEY = ["drive-darshan"] as const;
const STORAGE_KEY = "drive-darshan:last";
/** Ask Drive again at most this often when a Darshan screen opens. */
const STALE_MS = 5 * 60 * 1000;

type SavedDay = { date: string; photos: { id: string; name: string; thumbnailLink?: string }[] };

function fromSaved(saved: SavedDay): DarshanDay {
  // Links are rebuilt from the file id, so a changed API key never leaves
  // stale links in the saved copy. Photos already on the phone are found by
  // file id, so an expired resized-copy link doesn't matter offline.
  return { date: saved.date, photos: saved.photos.map(toDarshanPhoto) };
}

/**
 * The latest day's Darshan photos from Google Drive.
 *
 * The last good result is kept on the phone, so the screen opens at once,
 * works offline, and keeps showing the last Darshan if Drive can't be
 * reached. The photos themselves are cached on disk by expo-image, keyed by
 * file id, so each one downloads only once.
 */
export function useDriveDarshan() {
  const [saved, setSaved] = useState<DarshanDay | null>(null);
  const [savedLoaded, setSavedLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!cancelled && raw) setSaved(fromSaved(JSON.parse(raw) as SavedDay));
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setSavedLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const query = useQuery({
    queryKey: DRIVE_DARSHAN_KEY,
    queryFn: fetchLatestDarshanDay,
    staleTime: STALE_MS,
    retry: 1,
  });

  const live = query.data;
  useEffect(() => {
    if (!live) return;
    const toSave: SavedDay = {
      date: live.date,
      photos: live.photos.map(({ id, name, thumbnailLink }) => ({ id, name, thumbnailLink })),
    };
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(toSave)).catch(() => {});
  }, [live]);

  // A successful answer of "no photos yet" (null) still falls back to the
  // saved day, so a folder being emptied never blanks the screen.
  const day = live ?? saved;

  return {
    day,
    /** Nothing to show yet and still waiting for the phone's copy or Drive. */
    isLoading: !day && (!savedLoaded || query.isPending),
    /** Showing the saved copy because Drive couldn't be reached. */
    isShowingSaved: Boolean(!live && saved && query.isError),
    isRefreshing: query.isRefetching,
    refetch: query.refetch,
  };
}

/** Daily Darshan photos from Google Drive for a specific YYYY-MM-DD date (or explicit linked folder). */
export function useDriveDarshanByDate(date: string, overrideFolderId?: string | null, enabled = true) {
  return useQuery({
    queryKey: ["drive-darshan", "date", date, overrideFolderId ?? ""] as const,
    queryFn: () => fetchDriveDarshanByDate(date, overrideFolderId),
    enabled:
      enabled &&
      Boolean(DRIVE_DARSHAN.apiKey) &&
      (Boolean(overrideFolderId) || isDriveDarshanConfigured) &&
      /^\d{4}-\d{2}-\d{2}$/.test(date),
    staleTime: STALE_MS,
    retry: 1,
  });
}

/** Available YYYY-MM-DD folders in the public Google Drive folder, newest first. */
export function useDriveDarshanDates() {
  return useQuery({
    queryKey: ["drive-darshan", "dates"] as const,
    queryFn: fetchDriveAvailableDates,
    enabled: isDriveDarshanConfigured,
    staleTime: STALE_MS,
    retry: 1,
  });
}

/** All photos inside a Google Drive festival/album folder. */
export function useDriveFolderPhotos(folderId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: ["drive-darshan", "folder", folderId ?? ""] as const,
    queryFn: () => fetchDriveFolderPhotos(folderId!),
    enabled: enabled && Boolean(DRIVE_DARSHAN.apiKey && folderId),
    staleTime: STALE_MS,
    retry: 1,
  });
}

/** Cover photo for a Google Drive festival/album folder (explicit file ID or first image in folder). */
export function useDriveFolderCover(folderId: string | null | undefined, coverFileId?: string | null) {
  const query = useQuery({
    queryKey: ["drive-darshan", "cover", folderId ?? ""] as const,
    queryFn: () => fetchDriveFolderCover(folderId!),
    enabled: Boolean(DRIVE_DARSHAN.apiKey && folderId && !coverFileId),
    staleTime: 15 * 60 * 1000,
    retry: 1,
  });

  if (coverFileId) {
    return { photo: toDrivePhotoFromId(coverFileId, "Cover photo") as DarshanPhoto, isLoading: false };
  }
  return { photo: query.data ?? null, isLoading: query.isLoading };
}

/** Non-date subfolders in "SPACE Darshan" (and any "Festivals" subfolder) for 1-tap admin album linking. */
export function useDriveFestivalFolders(enabled = true) {
  return useQuery({
    queryKey: ["drive-darshan", "festival-folders"] as const,
    queryFn: fetchDriveFestivalFolders,
    enabled: enabled && isDriveDarshanConfigured,
    staleTime: STALE_MS,
    retry: 1,
  });
}
