// Deno edge function — the only way a darshan photo reaches Google Drive.
//
//   app (multipart/form-data)  ->  this function  ->  Drive  ->  darshans row
//
// The app never sees a Google credential: it sends the image with its own
// Supabase session token, and this function does the Drive half with secrets
// that exist only here.
//
// Deploy: supabase functions deploy darshan-drive-upload --no-verify-jwt
//   (--no-verify-jwt because this family of functions verifies the caller
//   itself — see _shared/auth.ts. The check is not skipped, it is moved.)
//
// Secrets it needs (supabase secrets set ...):
//   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN
//   DARSHAN_DRIVE_FOLDER_ID          — the "Darshan Photos" folder id
//   DARSHAN_DRIVE_FOLDER_LAYOUT      — optional: year-month (default) | year | flat
//   DARSHAN_MAX_UPLOAD_BYTES         — optional, default 20 MB
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected automatically.

import { DriveError, deleteFile, resolveFolderForDate, uploadFile } from "../_shared/googleDrive.ts";
import { corsHeaders, jsonResponse, requireDevotee, serviceClient } from "../_shared/auth.ts";

const DEFAULT_MAX_BYTES = 20 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/heic"]);
const SLOTS = new Set([
  "mangala_aarti",
  "shringar",
  "raj_bhoga",
  "dhoop",
  "sandhya",
  "shayana",
  "special",
]);

function extensionFor(mimeType: string): string {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/heic") return "heic";
  return "jpg";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const supabase = serviceClient();
  const devotee = await requireDevotee(req, supabase);
  if (!devotee) return jsonResponse({ error: "Sign in to upload a darshan photo." }, 401);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonResponse({ error: "Send the image as multipart/form-data." }, 400);
  }

  const image = form.get("image");
  const thumb = form.get("thumb");
  const darshanDate = String(form.get("darshan_date") ?? "");
  const slot = String(form.get("slot") ?? "");
  const title = form.get("title") ? String(form.get("title")) : null;
  const caption = form.get("caption") ? String(form.get("caption")) : null;
  const width = form.get("width") ? Number(form.get("width")) : null;
  const height = form.get("height") ? Number(form.get("height")) : null;

  // ---- Validation, before a single byte goes to Google ------------------
  if (!(image instanceof File)) {
    return jsonResponse({ error: "No image was attached." }, 400);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(darshanDate)) {
    return jsonResponse({ error: "darshan_date must be YYYY-MM-DD." }, 400);
  }
  if (!SLOTS.has(slot)) {
    return jsonResponse({ error: `Unknown slot "${slot}".` }, 400);
  }
  if (!ALLOWED_MIME.has(image.type)) {
    return jsonResponse({ error: `Unsupported image type "${image.type}".` }, 415);
  }

  const maxBytes = Number(Deno.env.get("DARSHAN_MAX_UPLOAD_BYTES") ?? DEFAULT_MAX_BYTES);
  if (image.size > maxBytes) {
    return jsonResponse(
      { error: `That photo is ${(image.size / 1024 / 1024).toFixed(1)} MB — the limit is ${(maxBytes / 1024 / 1024).toFixed(0)} MB.` },
      413,
    );
  }

  // ---- Drive ------------------------------------------------------------
  // Tracks what has been written so a later failure can undo it. A darshans
  // row that points at a file which was never stored is worse than no row,
  // so nothing is left behind on a partial failure.
  const uploaded: string[] = [];

  try {
    const folderId = await resolveFolderForDate(darshanDate, {
      lookup: async (path) => {
        const { data } = await supabase
          .from("drive_folders")
          .select("drive_folder_id")
          .eq("path", path)
          .maybeSingle();
        return data?.drive_folder_id ?? null;
      },
      remember: async (path, folderId) => {
        // Ignore-on-conflict then read back: if a concurrent upload inserted
        // the same path first, its id wins and both requests use one folder.
        await supabase.from("drive_folders").insert({ path, drive_folder_id: folderId }).select();
        const { data } = await supabase
          .from("drive_folders")
          .select("drive_folder_id")
          .eq("path", path)
          .maybeSingle();
        return data?.drive_folder_id ?? folderId;
      },
    });

    // Name collisions are impossible rather than handled: Drive happily keeps
    // two files with the same name, and the stamp keeps them distinguishable
    // to a human browsing the folder. The database keys off the file id.
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const baseName = `${darshanDate}-${slot}-${stamp}`;

    const mainFile = await uploadFile(
      folderId,
      `${baseName}.${extensionFor(image.type)}`,
      image.type,
      image,
    );
    uploaded.push(mainFile.id);

    let thumbFileId: string | null = null;
    if (thumb instanceof File && thumb.size > 0 && ALLOWED_MIME.has(thumb.type)) {
      const thumbFile = await uploadFile(
        folderId,
        `${baseName}-thumb.${extensionFor(thumb.type)}`,
        thumb.type,
        thumb,
      );
      thumbFileId = thumbFile.id;
      uploaded.push(thumbFile.id);
    }

    // ---- Database -------------------------------------------------------
    // created_by is the verified caller, never a value the client sent.
    // is_published stays false: same review step as before, unchanged by
    // where the bytes now live.
    const { data: row, error } = await supabase
      .from("darshans")
      .insert({
        darshan_date: darshanDate,
        slot,
        title,
        caption,
        image_path: null,
        thumb_path: null,
        drive_file_id: mainFile.id,
        drive_thumb_file_id: thumbFileId,
        drive_folder_id: folderId,
        width: Number.isFinite(width) ? width : null,
        height: Number.isFinite(height) ? height : null,
        created_by: devotee.id,
        is_published: false,
      })
      .select()
      .single();

    if (error) throw error;
    return jsonResponse({ darshan: row }, 201);
  } catch (error) {
    // Compensating delete: the row never happened, so neither should the
    // files. Best-effort — if this itself fails the file is orphaned in
    // Drive, which is recoverable by hand and still better than a row
    // pointing at nothing.
    await Promise.allSettled(uploaded.map((id) => deleteFile(id)));

    const status = error instanceof DriveError ? error.status : 500;
    const message = error instanceof Error ? error.message : "Upload failed.";
    console.error("darshan-drive-upload failed", message);
    return jsonResponse({ error: message }, status);
  }
});
