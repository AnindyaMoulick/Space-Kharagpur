import { Platform } from "react-native";
import { DRIVE_DARSHAN, isDriveDarshanConfigured } from "../constants/driveDarshan";

const API = "https://www.googleapis.com/drive/v3/files";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const DAY_NAME = /^\d{4}-\d{2}-\d{2}$/;
const FESTIVAL_PARENT_NAMES = new Set(["festivals", "albums", "featured", "featured albums"]);
/** How many of the newest day folders to try when the newest ones are empty. */
const DAYS_TO_TRY = 10;

/** Long edge, in px, of the photos the app downloads. */
const PHOTO_SIZE = 2048;

type DriveFile = { id: string; name: string; thumbnailLink?: string };
export type DriveFolderItem = { id: string; name: string };
export type DarshanPhoto = {
  id: string;
  name: string;
  /** Drive's resized copy (~0.8 MB) when it has one, else the original. */
  uri: string;
  /** The original file, used if the resized copy fails to load. */
  fullUri: string;
  /** Kept so the saved copy can rebuild `uri`. */
  thumbnailLink?: string;
};
export type DarshanDay = { date: string; photos: DarshanPhoto[] };

/** Headers Google needs to match an Android-restricted API key. */
export function driveHeaders(): Record<string, string> {
  if (Platform.OS !== "android" || !DRIVE_DARSHAN.androidCertSha1) return {};
  return {
    "X-Android-Package": DRIVE_DARSHAN.androidPackage,
    "X-Android-Cert": DRIVE_DARSHAN.androidCertSha1,
  };
}

export function drivePhotoUri(fileId: string): string {
  return `${API}/${encodeURIComponent(fileId)}?alt=media&key=${encodeURIComponent(DRIVE_DARSHAN.apiKey)}`;
}

/**
 * Drive's photos are often straight off a camera (8192×6144, ~10 MB).
 * Drive's own resized copy at 2048 px is about 12× smaller and still sharp
 * when zoomed on a phone, so that is what the app downloads; the original
 * is the fallback.
 */
export function toDarshanPhoto(file: DriveFile): DarshanPhoto {
  const resized = file.thumbnailLink ? file.thumbnailLink.replace(/=s\d+(-c)?$/, "") + `=s${PHOTO_SIZE}` : null;
  const fullUri = drivePhotoUri(file.id);
  return { id: file.id, name: file.name, uri: resized ?? fullUri, fullUri, thumbnailLink: file.thumbnailLink };
}

/** Build a DarshanPhoto directly from a Drive file ID (for favorites or explicit covers). */
export function toDrivePhotoFromId(fileId: string, name?: string | null): DarshanPhoto {
  const fullUri = drivePhotoUri(fileId);
  return { id: fileId, name: name || fileId, uri: fullUri, fullUri };
}

/**
 * Extract a Google Drive folder ID from either a full share link
 * (e.g. https://drive.google.com/drive/folders/<ID>?usp=sharing) or a raw ID.
 */
export function extractDriveFolderId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const folderMatch = /\/folders\/([a-zA-Z0-9_-]{10,})/.exec(trimmed);
  if (folderMatch?.[1]) return folderMatch[1];
  const idParam = /[?&]id=([a-zA-Z0-9_-]{10,})/.exec(trimmed);
  if (idParam?.[1]) return idParam[1];
  if (/^[a-zA-Z0-9_-]{10,}$/.test(trimmed)) return trimmed;
  return null;
}

/**
 * Extract a Google Drive file ID from a share link
 * (e.g. https://drive.google.com/file/d/<ID>/view) or a raw ID.
 */
export function extractDriveFileId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const fileMatch = /\/file\/d\/([a-zA-Z0-9_-]{10,})/.exec(trimmed);
  if (fileMatch?.[1]) return fileMatch[1];
  const idParam = /[?&]id=([a-zA-Z0-9_-]{10,})/.exec(trimmed);
  if (idParam?.[1]) return idParam[1];
  if (/^[a-zA-Z0-9_-]{10,}$/.test(trimmed)) return trimmed;
  return null;
}

async function listFiles(params: Record<string, string>): Promise<DriveFile[]> {
  const query = new URLSearchParams({ ...params, key: DRIVE_DARSHAN.apiKey, supportsAllDrives: "true" });
  const response = await fetch(`${API}?${query.toString()}`, { headers: driveHeaders() });
  if (!response.ok) {
    // Logged for us; the screen shows saved photos or a friendly message.
    const body = await response.text().catch(() => "");
    console.warn(`Drive Darshan request failed (${response.status}): ${body.slice(0, 300)}`);
    throw new Error(`Drive ${response.status}`);
  }
  const json = (await response.json()) as { files?: DriveFile[] };
  return json.files ?? [];
}

/**
 * The newest day folder that has photos in it, with its photos in name
 * order (01.jpg, 02.jpg…). If today's folder is missing or still empty, the
 * most recent day with photos is shown instead. Returns null when no day has
 * any photos yet.
 */
export async function fetchLatestDarshanDay(): Promise<DarshanDay | null> {
  if (!isDriveDarshanConfigured) return null;

  // Asks for a few more than one folder so a stray non-date folder name, or
  // a day folder created before its photos finished uploading, doesn't hide
  // the latest real day.
  const folders = await listFiles({
    q: `'${DRIVE_DARSHAN.parentFolderId}' in parents and mimeType = '${FOLDER_MIME}' and trashed = false`,
    orderBy: "name desc",
    pageSize: "30",
    fields: "files(id,name)",
  });
  const days = folders.filter((f) => DAY_NAME.test(f.name.trim())).slice(0, DAYS_TO_TRY);

  for (const day of days) {
    const images = await listFiles({
      q: `'${day.id}' in parents and mimeType contains 'image/' and trashed = false`,
      orderBy: "name",
      pageSize: "100",
      fields: "files(id,name,thumbnailLink)",
    });
    if (images.length > 0) {
      return { date: day.name.trim(), photos: images.map(toDarshanPhoto) };
    }
  }
  return null;
}

/** All image photos inside a given public Google Drive folder, ordered by name. */
export async function fetchDriveFolderPhotos(folderId: string): Promise<DarshanPhoto[]> {
  if (!DRIVE_DARSHAN.apiKey || !folderId) return [];
  const images = await listFiles({
    q: `'${folderId}' in parents and mimeType contains 'image/' and trashed = false`,
    orderBy: "name",
    pageSize: "100",
    fields: "files(id,name,thumbnailLink)",
  });
  return images.map(toDarshanPhoto);
}

/** First image inside a Drive folder, used as automatic album cover photo. */
export async function fetchDriveFolderCover(folderId: string): Promise<DarshanPhoto | null> {
  if (!DRIVE_DARSHAN.apiKey || !folderId) return null;
  const images = await listFiles({
    q: `'${folderId}' in parents and mimeType contains 'image/' and trashed = false`,
    orderBy: "name",
    pageSize: "1",
    fields: "files(id,name,thumbnailLink)",
  });
  return images[0] ? toDarshanPhoto(images[0]) : null;
}

/**
 * Photos inside a specific YYYY-MM-DD subfolder of the public Drive folder,
 * or from an explicit override `folderId` if linked for that date.
 */
export async function fetchDriveDarshanByDate(date: string, overrideFolderId?: string | null): Promise<DarshanDay | null> {
  if (!DRIVE_DARSHAN.apiKey || !DAY_NAME.test(date)) return null;

  if (overrideFolderId) {
    const photos = await fetchDriveFolderPhotos(overrideFolderId);
    return photos.length > 0 ? { date, photos } : null;
  }

  if (!isDriveDarshanConfigured) return null;
  const folders = await listFiles({
    q: `'${DRIVE_DARSHAN.parentFolderId}' in parents and mimeType = '${FOLDER_MIME}' and name = '${date}' and trashed = false`,
    pageSize: "1",
    fields: "files(id,name)",
  });
  const folder = folders[0];
  if (!folder) return null;

  const photos = await fetchDriveFolderPhotos(folder.id);
  return photos.length > 0 ? { date, photos } : null;
}

/** All YYYY-MM-DD subfolder names available in the public Drive folder, newest first. */
export async function fetchDriveAvailableDates(): Promise<string[]> {
  if (!isDriveDarshanConfigured) return [];
  const folders = await listFiles({
    q: `'${DRIVE_DARSHAN.parentFolderId}' in parents and mimeType = '${FOLDER_MIME}' and trashed = false`,
    orderBy: "name desc",
    pageSize: "100",
    fields: "files(id,name)",
  });
  return folders.map((f) => f.name.trim()).filter((name) => DAY_NAME.test(name));
}

/**
 * Discover non-date subfolders inside the root "SPACE Darshan" Drive folder
 * (and inside any "Festivals" / "Albums" subfolder if present), so admins
 * can pick a festival Drive folder with one tap.
 */
export async function fetchDriveFestivalFolders(): Promise<DriveFolderItem[]> {
  if (!isDriveDarshanConfigured) return [];
  const rootFolders = await listFiles({
    q: `'${DRIVE_DARSHAN.parentFolderId}' in parents and mimeType = '${FOLDER_MIME}' and trashed = false`,
    orderBy: "name",
    pageSize: "100",
    fields: "files(id,name)",
  });

  const direct: DriveFolderItem[] = [];
  const containerIds: string[] = [];

  for (const folder of rootFolders) {
    const trimmed = folder.name.trim();
    if (DAY_NAME.test(trimmed)) continue;
    if (FESTIVAL_PARENT_NAMES.has(trimmed.toLowerCase())) {
      containerIds.push(folder.id);
    } else {
      direct.push({ id: folder.id, name: trimmed });
    }
  }

  for (const parentId of containerIds) {
    const nested = await listFiles({
      q: `'${parentId}' in parents and mimeType = '${FOLDER_MIME}' and trashed = false`,
      orderBy: "name",
      pageSize: "100",
      fields: "files(id,name)",
    });
    for (const folder of nested) {
      direct.push({ id: folder.id, name: folder.name.trim() });
    }
  }

  return direct;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const pad2 = (n: number) => String(n).padStart(2, "0");

/** "2026-12-15" → "15 Dec 2026". */
export function formatDarshanDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return date;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** "2026-12-17" → "17 December 2026". */
export function formatDarshanLongDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return date;
  return `${pad2(d)} ${LONG_MONTHS[m - 1]} ${y}`;
}

/** "2026-12-17" → "17/12/2026". */
export function formatDarshanSlashDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return date;
  return `${pad2(d)}/${pad2(m)}/${y}`;
}
