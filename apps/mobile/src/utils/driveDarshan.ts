import { Platform } from "react-native";
import { DRIVE_DARSHAN, isDriveDarshanConfigured } from "../constants/driveDarshan";

const API = "https://www.googleapis.com/drive/v3/files";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const DAY_NAME = /^\d{4}-\d{2}-\d{2}$/;
/** How many of the newest day folders to try when the newest ones are empty. */
const DAYS_TO_TRY = 10;

/** Long edge, in px, of the photos the app downloads. */
const PHOTO_SIZE = 2048;

type DriveFile = { id: string; name: string; thumbnailLink?: string };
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

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-15" → "15 Dec 2026". */
export function formatDarshanDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return date;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
