// Deno edge function — removes a Drive-stored darshan, row and files.
//
//   POST { "darshan_id": "..." }
//
// ORDER OF OPERATIONS, and why it isn't the obvious one.
//
// The row is deleted first, then the Drive files. Doing it the other way
// round — Drive first — leaves the app broken if the second step fails: a
// darshans row survives pointing at bytes that no longer exist, and every
// gallery that renders it shows a hole. This order can only fail the other
// way: the row is gone (which is what the admin asked for) and a file is
// left in Drive. That leftover is recorded in `drive_orphans` so it can be
// swept up later, and it is invisible to the app either way.
//
// Deploy: supabase functions deploy darshan-drive-delete --no-verify-jwt

import { deleteFile } from "../_shared/googleDrive.ts";
import { corsHeaders, jsonResponse, requireDevotee, serviceClient } from "../_shared/auth.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const supabase = serviceClient();
  const devotee = await requireDevotee(req, supabase);
  if (!devotee) return jsonResponse({ error: "Not signed in" }, 401);

  let darshanId: string | undefined;
  try {
    darshanId = (await req.json()).darshan_id;
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }
  if (!darshanId) return jsonResponse({ error: "darshan_id is required" }, 400);

  const { data: darshan } = await supabase
    .from("darshans")
    .select("id, drive_file_id, drive_thumb_file_id, created_by, is_published")
    .eq("id", darshanId)
    .maybeSingle();

  if (!darshan) return jsonResponse({ error: "Not found" }, 404);

  // The same boundary darshans_delete enforces in RLS: a darshan manager (admin or manage_darshan) removes
  // anything, a devotee only their own submission and only while it is still
  // unpublished. Restated because the service role bypasses RLS.
  const canDelete =
    devotee.can_manage_darshan || (darshan.created_by === devotee.id && !darshan.is_published);
  if (!canDelete) {
    return jsonResponse({ error: "You can't delete this darshan." }, 403);
  }

  const { error: deleteError } = await supabase.from("darshans").delete().eq("id", darshan.id);
  if (deleteError) {
    // Nothing has been touched in Drive yet, so there is nothing to undo.
    return jsonResponse({ error: `Couldn't delete: ${deleteError.message}` }, 500);
  }

  const fileIds = [darshan.drive_file_id, darshan.drive_thumb_file_id].filter(
    (id): id is string => Boolean(id),
  );

  const results = await Promise.allSettled(fileIds.map((id) => deleteFile(id)));
  const orphans = fileIds.filter((_, index) => results[index].status === "rejected");

  if (orphans.length > 0) {
    // Recorded, not retried inline: the admin's delete already succeeded as
    // far as the app is concerned, and blocking their UI on a Drive retry
    // would be the wrong trade.
    await supabase.from("drive_orphans").insert(
      orphans.map((fileId) => ({ drive_file_id: fileId, darshan_id: darshan.id })),
    );
    console.error("drive delete left orphans", orphans);
  }

  return jsonResponse({ deleted: darshan.id, orphaned: orphans.length });
});
