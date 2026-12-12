// Deno edge function — serves a Drive-stored darshan image to the app.
//
// The Drive folder stays private. Devotees never sign in to Google; they ask
// this function, it checks their Supabase session, and only then does it
// fetch the bytes from Drive with the server's own credentials and stream
// them back.
//
//   GET /darshan-image?id=<darshan id>[&variant=thumb][&token=<access token>]
//
// The `token` query param exists because a browser <img> cannot send an
// Authorization header; on native the app sends the header instead. Both
// paths verify the same Supabase access token (see _shared/auth.ts).
//
// Deploy: supabase functions deploy darshan-image --no-verify-jwt

import { downloadFile } from "../_shared/googleDrive.ts";
import { corsHeaders, jsonResponse, requireDevotee, serviceClient } from "../_shared/auth.ts";

/**
 * Long, and private rather than public: the response is scoped to one signed-in
 * devotee, so it may sit in that device's cache but never in a shared proxy.
 * Darshan images are immutable once uploaded, which is what makes a year safe.
 */
const CACHE_CONTROL = "private, max-age=31536000, immutable";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);

  const url = new URL(req.url);
  const darshanId = url.searchParams.get("id");
  const variant = url.searchParams.get("variant");
  if (!darshanId) return jsonResponse({ error: "id is required" }, 400);

  const supabase = serviceClient();
  const devotee = await requireDevotee(req, supabase);
  if (!devotee) return jsonResponse({ error: "Not signed in" }, 401);

  const { data: darshan, error } = await supabase
    .from("darshans")
    .select("id, drive_file_id, drive_thumb_file_id, is_published, created_by")
    .eq("id", darshanId)
    .maybeSingle();

  if (error || !darshan) return jsonResponse({ error: "Not found" }, 404);

  // Mirrors the darshans_select RLS policy exactly — this function runs with
  // the service role, which bypasses RLS, so the visibility rule has to be
  // restated here or an unpublished submission would be readable by anyone
  // who guessed its id.
  const canSee = darshan.is_published || devotee.can_manage_darshan || darshan.created_by === devotee.id;
  if (!canSee) return jsonResponse({ error: "Not found" }, 404);

  const fileId =
    variant === "thumb" ? (darshan.drive_thumb_file_id ?? darshan.drive_file_id) : darshan.drive_file_id;
  if (!fileId) {
    // A row from before the Drive migration — its bytes are in Supabase
    // Storage and the app addresses those directly, so it should never ask
    // this function for them.
    return jsonResponse({ error: "This darshan is not stored in Drive" }, 404);
  }

  const driveResponse = await downloadFile(fileId);
  if (!driveResponse.ok || !driveResponse.body) {
    console.error("drive download failed", fileId, driveResponse.status);
    return jsonResponse({ error: "Couldn't load the image" }, 502);
  }

  // Streamed straight through — the image is never buffered in the
  // function's memory, so a large photo can't blow the instance's limit.
  return new Response(driveResponse.body, {
    status: 200,
    headers: {
      ...corsHeaders,
      "Content-Type": driveResponse.headers.get("Content-Type") ?? "image/jpeg",
      "Cache-Control": CACHE_CONTROL,
    },
  });
});
