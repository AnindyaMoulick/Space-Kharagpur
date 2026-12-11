// Google Drive access for the edge functions, in one place.
//
// AUTH MODEL — OAuth 2.0 refresh token, not a service account.
//
// The Drive that stores these photos belongs to a consumer Gmail account.
// A service account has no Drive storage quota of its own: uploading into a
// folder a Gmail user shared with it fails with `storageQuotaExceeded`, and
// the normal fix (domain-wide delegation, impersonating the owner) requires
// Google Workspace, which a gmail.com address doesn't have. A refresh token
// issued once by the owner account sidesteps both: every file is *owned by*
// that account and counts against its own 15 GB, exactly as if the owner had
// uploaded it by hand.
//
// The refresh token, client id and client secret live in Supabase function
// secrets — they are read here at runtime and never travel to the app.
//
// SCOPE — https://www.googleapis.com/auth/drive.file, which grants access
// only to files and folders this integration itself created. It cannot read
// anything else in that Drive. The consequence is that the "Darshan Photos"
// root folder must be created *through this integration* (see
// scripts/google-drive-setup.mjs), not by hand in the Drive web UI: a
// hand-made folder is invisible under drive.file. That trade is deliberate —
// the alternative is the full `drive` scope, which would hand this backend
// the owner's entire Drive.

const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const DRIVE_API = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD_API = "https://www.googleapis.com/upload/drive/v3";

/** Refreshed access tokens last an hour; renew a minute early to avoid an expiry race mid-request. */
const TOKEN_SKEW_MS = 60_000;

let cachedToken: { value: string; expiresAt: number } | null = null;

export class DriveError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "DriveError";
  }
}

function requireEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    throw new DriveError(`${name} is not configured on this function`, 500);
  }
  return value;
}

/**
 * A valid access token, minted from the refresh token and cached in module
 * scope. Edge function instances are reused between requests, so a warm
 * instance spends no round trip on this at all.
 */
export async function getAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + TOKEN_SKEW_MS) {
    return cachedToken.value;
  }

  const body = new URLSearchParams({
    client_id: requireEnv("GOOGLE_CLIENT_ID"),
    client_secret: requireEnv("GOOGLE_CLIENT_SECRET"),
    refresh_token: requireEnv("GOOGLE_REFRESH_TOKEN"),
    grant_type: "refresh_token",
  });

  const response = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!response.ok) {
    const detail = await response.text();
    // A revoked or rotated refresh token lands here (invalid_grant). It is
    // the one failure that needs a human: re-run the setup script.
    throw new DriveError(`Google refused the refresh token: ${detail}`, 502);
  }

  const json = await response.json();
  cachedToken = {
    value: json.access_token,
    expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
  };
  return cachedToken.value;
}

async function driveFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await getAccessToken();
  return fetch(`${DRIVE_API}${path}`, {
    ...init,
    headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` },
  });
}

/** Looks for a child folder by exact name. Returns its id, or null. */
async function findChildFolder(parentId: string, name: string): Promise<string | null> {
  // Single quotes inside a folder name would break the query string, so they
  // are escaped the way Drive's query grammar expects.
  const escaped = name.replace(/'/g, "\\'");
  const query = [
    `name = '${escaped}'`,
    `'${parentId}' in parents`,
    "mimeType = 'application/vnd.google-apps.folder'",
    "trashed = false",
  ].join(" and ");

  const response = await driveFetch(
    `/files?q=${encodeURIComponent(query)}&fields=files(id,name)&pageSize=1`,
  );
  if (!response.ok) {
    throw new DriveError(`Drive folder lookup failed: ${await response.text()}`, 502);
  }
  const json = await response.json();
  return json.files?.[0]?.id ?? null;
}

async function createChildFolder(parentId: string, name: string): Promise<string> {
  const response = await driveFetch("/files?fields=id", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name,
      mimeType: "application/vnd.google-apps.folder",
      parents: [parentId],
    }),
  });
  if (!response.ok) {
    throw new DriveError(`Drive folder create failed: ${await response.text()}`, 502);
  }
  return (await response.json()).id;
}

/**
 * Resolves (creating on first use) the folder a darshan dated `date` belongs
 * in, under the configured root.
 *
 * Layout is configurable via DARSHAN_DRIVE_FOLDER_LAYOUT:
 *   "year-month" (default) -> Darshan Photos/2026/August
 *   "year"                 -> Darshan Photos/2026
 *   "flat"                 -> Darshan Photos
 *
 * `lookupCached`/`rememberFolder` come from the caller so the ids can be
 * memoised in the `drive_folders` table — without that, every upload would
 * cost two extra Drive round trips, and two uploads racing on the first day
 * of a month could each create their own "August". The table's unique
 * constraint on the path is what makes that race resolve to one folder.
 */
export async function resolveFolderForDate(
  date: string,
  cache: {
    lookup: (path: string) => Promise<string | null>;
    remember: (path: string, folderId: string) => Promise<string>;
  },
): Promise<string> {
  const rootId = requireEnv("DARSHAN_DRIVE_FOLDER_ID");
  const layout = Deno.env.get("DARSHAN_DRIVE_FOLDER_LAYOUT") ?? "year-month";
  if (layout === "flat") return rootId;

  const [year, month] = date.split("-");
  const monthName = new Date(`${date}T00:00:00Z`).toLocaleString("en-US", {
    month: "long",
    timeZone: "UTC",
  });

  const segments = layout === "year" ? [year] : [year, monthName];

  let parentId = rootId;
  let path = "";
  for (const segment of segments) {
    path = path ? `${path}/${segment}` : segment;

    const cached = await cache.lookup(path);
    if (cached) {
      parentId = cached;
      continue;
    }

    // Not in our table — it may still exist in Drive (table wiped, folder
    // made by an earlier run), so look before creating. This is what stops
    // duplicate "2026" folders piling up.
    const existing = await findChildFolder(parentId, segment);
    const folderId = existing ?? (await createChildFolder(parentId, segment));

    // remember() returns the id that actually won the insert, so a
    // concurrent request that created its own folder still converges.
    parentId = await cache.remember(path, folderId);
  }

  return parentId;
}

export interface UploadedFile {
  id: string;
  name: string;
}

/**
 * Uploads one image. Multipart (not resumable) — these are compressed
 * darshan photos in the hundreds of KB, well inside the 5 MB that Google
 * recommends multipart for. MAX_UPLOAD_BYTES in the caller keeps it that way.
 */
export async function uploadFile(
  folderId: string,
  name: string,
  mimeType: string,
  data: Blob,
): Promise<UploadedFile> {
  const token = await getAccessToken();
  const boundary = `darshan-${crypto.randomUUID()}`;
  const metadata = JSON.stringify({ name, parents: [folderId] });

  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
    metadata,
    `\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
    data,
    `\r\n--${boundary}--\r\n`,
  ]);

  const response = await fetch(`${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id,name`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (!response.ok) {
    const detail = await response.text();
    // 403 storageQuotaExceeded means the Drive is full (or a service account
    // slipped into the config); 401 means the token was rejected.
    throw new DriveError(`Drive upload failed: ${detail}`, response.status === 403 ? 507 : 502);
  }

  return await response.json();
}

/** Streams a file's bytes back. The Response is handed straight to the caller so nothing is buffered in memory. */
export async function downloadFile(fileId: string): Promise<Response> {
  const token = await getAccessToken();
  return fetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

/** Deletes a file. A 404 counts as success — the goal state is "not there". */
export async function deleteFile(fileId: string): Promise<void> {
  const response = await driveFetch(`/files/${encodeURIComponent(fileId)}`, { method: "DELETE" });
  if (!response.ok && response.status !== 404) {
    throw new DriveError(`Drive delete failed: ${await response.text()}`, 502);
  }
}
