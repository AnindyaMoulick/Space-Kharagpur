// Deno edge function — invoked by the `darshans_notify_on_publish` Postgres
// trigger (see supabase/darshan-push.sql) via pg_net whenever a darshans
// row transitions into is_published = true. Fans that single event out to
// every devotee opted into darshan_notifications_enabled with a registered
// device, via Expo's push API.
//
// Deploy: supabase functions deploy send-darshan-push
// Secrets it needs (supabase secrets set ...):
//   DARSHAN_PUSH_SECRET        — must match the 'darshan_push_shared_secret'
//                                 Vault value the trigger sends as the
//                                 x-darshan-push-secret header.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are already injected into every
// edge function's env automatically — not something you set by hand.
//
// This file intentionally does NOT import from packages/api — edge
// functions run on Deno, a separate runtime from the Expo app, so slot
// labels are duplicated here in miniature rather than shared. Keep in sync
// with apps/mobile/src/constants/darshan.ts if the slot list ever changes.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.111.0";

const SLOT_LABELS: Record<string, string> = {
  mangala_aarti: "Mangala Aarti",
  shringar: "Shringar",
  raj_bhoga: "Raj Bhoga",
  dhoop: "Dhoop Aarti",
  sandhya: "Sandhya Aarti",
  shayana: "Shayana Aarti",
  special: "Special Darshan",
};

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
// Expo's push API caps a single request at 100 messages.
const CHUNK_SIZE = 100;

interface ExpoPushTicket {
  status: "ok" | "error";
  message?: string;
  details?: { error?: string };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const expectedSecret = Deno.env.get("DARSHAN_PUSH_SECRET");
  const providedSecret = req.headers.get("x-darshan-push-secret");
  if (!expectedSecret || providedSecret !== expectedSecret) {
    return new Response("Unauthorized", { status: 401 });
  }

  let darshanId: string | undefined;
  try {
    const body = await req.json();
    darshanId = body.darshan_id;
  } catch {
    return new Response("Invalid JSON body", { status: 400 });
  }
  if (!darshanId) {
    return new Response("darshan_id is required", { status: 400 });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  const { data: darshan, error: darshanError } = await supabase
    .from("darshans")
    .select("id, slot, title, darshan_date")
    .eq("id", darshanId)
    .single();
  if (darshanError || !darshan) {
    return new Response(`Darshan not found: ${darshanError?.message ?? "no row"}`, { status: 404 });
  }

  // Opted-in devotees with at least one registered device.
  const { data: recipients, error: recipientsError } = await supabase
    .from("device_push_tokens")
    .select("expo_push_token, devotee_id, devotees!inner(darshan_notifications_enabled)")
    .eq("devotees.darshan_notifications_enabled", true);
  if (recipientsError) {
    return new Response(`Failed to load recipients: ${recipientsError.message}`, { status: 500 });
  }

  const tokens = [...new Set((recipients ?? []).map((r) => r.expo_push_token))];
  if (tokens.length === 0) {
    return new Response(JSON.stringify({ sent: 0, reason: "no opted-in devices" }), { status: 200 });
  }

  const slotLabel = SLOT_LABELS[darshan.slot] ?? darshan.slot;
  const title = darshan.title || `${slotLabel} Darshan`;
  const messages = tokens.map((to) => ({
    to,
    title: "New Darshan 🙏",
    body: title,
    sound: "default",
    data: { darshanId: darshan.id, url: `space-kharagpur://darshan/${darshan.id}` },
  }));

  const invalidTokens: string[] = [];
  let sent = 0;

  for (let i = 0; i < messages.length; i += CHUNK_SIZE) {
    const chunk = messages.slice(i, i + CHUNK_SIZE);
    const response = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(chunk),
    });
    const result = await response.json();
    const tickets: ExpoPushTicket[] = result.data ?? [];
    tickets.forEach((ticket, idx) => {
      if (ticket.status === "ok") {
        sent += 1;
      } else if (ticket.details?.error === "DeviceNotRegistered") {
        invalidTokens.push(chunk[idx].to);
      }
    });
  }

  // Prune tokens Expo says are dead (app uninstalled, etc.) — best-effort,
  // a failure here shouldn't turn an otherwise-successful send into an error.
  if (invalidTokens.length > 0) {
    await supabase.from("device_push_tokens").delete().in("expo_push_token", invalidTokens);
  }

  return new Response(JSON.stringify({ sent, pruned: invalidTokens.length }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});
