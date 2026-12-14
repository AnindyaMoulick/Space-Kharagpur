// Deno edge function: sends the push notification for one newly created
// item. Called by the `notify_push` Postgres trigger (see
// supabase/migrations/2026-12-16-push-notifications.sql) through pg_net,
// once per INSERT into:
//   notifications   -> "New Notice"            (everyone, or one devotee)
//   announcements   -> "New Announcement"      (everyone)
//   home_events     -> "New Event: {title}"    (everyone)
//   programs        -> "New Announcement"      (everyone)
//   admin_messages  -> chat: devotee -> admins, admin reply -> that devotee
//   services        -> "New Seva Added"        (everyone)
//   daily_sevas     -> "Today's Daily Seva"    (everyone)
//
// Pushes go out through Expo's push service (which delivers via FCM on
// Android and APNs on iOS) to the Expo push tokens the app saves in
// device_push_tokens. Expo has no topics, so "everyone" is a fan-out over
// those tokens, 100 per request; fine for a temple community's size.
//
// Deploy:  supabase functions deploy send-push --no-verify-jwt
//   (--no-verify-jwt because the caller is the database, not a signed-in
//   user; the shared secret below is what authorises it.)
// Secret:  supabase secrets set PUSH_SECRET=<long random string>
//   Must equal the 'push_shared_secret' Vault value the trigger sends.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected automatically.
// Nothing secret is ever shipped in the app.
//
// Deliberately does not import packages/api: edge functions run on Deno.

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.111.0";

type Kind = "notice" | "announcement" | "event" | "program" | "chat" | "seva" | "daily_seva";
const KINDS: readonly Kind[] = ["notice", "announcement", "event", "program", "chat", "seva", "daily_seva"];

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const CHUNK_SIZE = 100;
/** Android channel the app creates (see usePushNotifications.ts). */
const CHANNEL_ID = "temple-updates";
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

interface Push {
  title: string;
  body: string;
  data: Record<string, string>;
  image?: string | null;
  /** Devotee ids to send to; null = every (non-removed) devotee. */
  recipients: string[] | null;
  /** Never notify the person who created the item. */
  excludeDevoteeId?: string | null;
}

interface ExpoPushTicket {
  status: "ok" | "error";
  details?: { error?: string };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** First line, trimmed, at most `max` characters. */
function preview(text: string | null | undefined, max = 140): string {
  const line = (text ?? "").trim().split(/\r?\n/).find((l) => l.trim()) ?? "";
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}

/** "2026-12-20" -> "Sun, 20 Dec". */
function dateLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number) as [number, number, number];
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]!.slice(0, 3);
  return `${weekday}, ${d} ${MONTHS[m - 1]}`;
}

/** "18:30" -> "6:30 PM". */
function timeLabel(hhmm: string | null | undefined): string {
  if (!hhmm) return "";
  const [h, min] = hhmm.split(":").map(Number) as [number, number];
  return `${h % 12 || 12}:${String(min).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

async function buildPush(supabase: SupabaseClient, kind: Kind, id: string): Promise<Push | string> {
  switch (kind) {
    case "notice": {
      // select("*"): recipient_devotee_id (personal reminders) only exists
      // on databases that ran the reminders migration.
      const { data: n } = await supabase.from("notifications").select("*").eq("id", id).maybeSingle();
      if (!n) return "notice not found";
      // Scheduled notices aren't delivered by anything yet; don't push early.
      if (n.send_at && new Date(n.send_at).getTime() > Date.now() + 60_000) return "scheduled for later";
      return {
        title: "New Notice",
        body: preview(n.message),
        data: { type: "notice", id: n.id },
        recipients: n.recipient_devotee_id ? [n.recipient_devotee_id] : null,
        excludeDevoteeId: n.sent_by,
      };
    }
    case "announcement": {
      const { data: a } = await supabase
        .from("announcements")
        .select("id, title, text, image_url, created_by")
        .eq("id", id)
        .maybeSingle();
      if (!a) return "announcement not found";
      const heading = preview(a.title, 80);
      const details = preview(a.text, 100);
      return {
        title: "New Announcement",
        body: [heading, details].filter(Boolean).join(" – ") || "Tap to see the new poster",
        data: { type: "announcement", id: a.id, imageUrl: a.image_url ?? "", title: a.title ?? "" },
        image: a.image_url,
        recipients: null,
        excludeDevoteeId: a.created_by,
      };
    }
    case "event": {
      const { data: e } = await supabase
        .from("home_events")
        .select("id, title, event_date, event_time, short_description, image_url, created_by")
        .eq("id", id)
        .maybeSingle();
      if (!e) return "event not found";
      const when = [dateLabel(e.event_date), timeLabel(e.event_time)].filter(Boolean).join(", ");
      return {
        title: `New Event: ${preview(e.title, 80)}`,
        body: `${when} – ${preview(e.short_description, 120)}`,
        data: { type: "event", id: e.id },
        image: e.image_url,
        recipients: null,
        excludeDevoteeId: e.created_by,
      };
    }
    case "program": {
      const { data: p } = await supabase
        .from("programs")
        .select("id, title, weekday, program_date, start_time, venue, created_by")
        .eq("id", id)
        .maybeSingle();
      if (!p) return "program not found";
      const day = p.weekday !== null ? `Every ${WEEKDAYS[p.weekday]}` : dateLabel(p.program_date);
      const when = [`${day}, ${timeLabel(p.start_time)}`, p.venue].filter(Boolean).join(" · ");
      return {
        title: "New Announcement",
        body: `${preview(p.title, 80)} – ${when}`,
        data: { type: "program", id: p.id },
        recipients: null,
        excludeDevoteeId: p.created_by,
      };
    }
    case "seva": {
      const { data: s } = await supabase
        .from("services")
        .select("id, title, description")
        .eq("id", id)
        .maybeSingle();
      if (!s) return "seva not found";
      const details = preview(s.description, 100);
      return {
        title: "New Seva Added",
        body: [preview(s.title, 80), details].filter(Boolean).join(" – "),
        data: { type: "seva", id: s.id },
        recipients: null,
      };
    }
    case "daily_seva": {
      const { data: d } = await supabase
        .from("daily_sevas")
        .select("id, title, seva_date, start_time, end_time, created_by")
        .eq("id", id)
        .maybeSingle();
      if (!d) return "daily seva not found";
      const when = `${dateLabel(d.seva_date)}, ${timeLabel(d.start_time)}–${timeLabel(d.end_time)}`;
      return {
        title: "Today's Daily Seva",
        body: `${preview(d.title, 80)} – ${when}`,
        data: { type: "daily_seva", id: d.id, date: d.seva_date },
        recipients: null,
        excludeDevoteeId: d.created_by,
      };
    }
    case "chat": {
      const { data: m } = await supabase
        .from("admin_messages")
        .select("id, devotee_id, sender_id, message")
        .eq("id", id)
        .maybeSingle();
      if (!m) return "message not found";
      if (m.sender_id === m.devotee_id) {
        // Devotee wrote in: every admin hears about it.
        const [{ data: sender }, { data: admins }] = await Promise.all([
          supabase.from("devotees").select("name").eq("id", m.sender_id).maybeSingle(),
          supabase.from("devotees").select("id").eq("is_admin", true).is("removed_at", null),
        ]);
        return {
          title: `New message from ${sender?.name ?? "a devotee"}`,
          body: preview(m.message),
          data: { type: "chat", devoteeId: m.devotee_id, role: "admin" },
          recipients: (admins ?? []).map((a) => a.id),
          excludeDevoteeId: m.sender_id,
        };
      }
      // An admin replied: only the devotee whose thread it is.
      return {
        title: "Reply from Temple Admin",
        body: preview(m.message),
        data: { type: "chat", devoteeId: m.devotee_id, role: "devotee" },
        recipients: [m.devotee_id],
        excludeDevoteeId: m.sender_id,
      };
    }
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const expected = Deno.env.get("PUSH_SECRET");
  if (!expected || req.headers.get("x-push-secret") !== expected) {
    return new Response("Unauthorized", { status: 401 });
  }

  let kind: Kind;
  let id: string;
  /** The signed-in user whose insert fired the trigger (null if none). */
  let actor: string | null = null;
  try {
    ({ kind, id, actor = null } = await req.json());
  } catch {
    return new Response("Invalid JSON body", { status: 400 });
  }
  if (!KINDS.includes(kind) || !id) {
    return new Response("kind and id are required", { status: 400 });
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");

  const push = await buildPush(supabase, kind, id);
  if (typeof push === "string") return json({ sent: 0, reason: push });

  // Once per item: a retried or duplicated trigger call finds the row
  // already there and stops.
  const { error: logError } = await supabase.from("push_log").insert({ kind, item_id: id });
  if (logError) {
    if (logError.code === "23505") return json({ sent: 0, reason: "already sent" });
    return json({ error: logError.message }, 500);
  }

  let query = supabase
    .from("device_push_tokens")
    .select("expo_push_token, devotee_id, devotees!inner(removed_at)")
    .is("devotees.removed_at", null);
  if (push.recipients) {
    if (push.recipients.length === 0) return json({ sent: 0, reason: "no recipients" });
    query = query.in("devotee_id", push.recipients);
  }
  const { data: rows, error } = await query;
  if (error) return json({ error: error.message }, 500);

  const excluded = new Set([push.excludeDevoteeId, actor].filter(Boolean));
  const tokens = [
    ...new Set((rows ?? []).filter((r) => !excluded.has(r.devotee_id)).map((r) => r.expo_push_token)),
  ];
  if (tokens.length === 0) return json({ sent: 0, reason: "no registered devices" });

  const messages = tokens.map((to) => ({
    to,
    title: push.title,
    body: push.body,
    data: push.data,
    sound: "default",
    priority: "high",
    channelId: CHANNEL_ID,
    // Big picture: Android shows it as is; iOS needs a notification
    // service extension, so there it is simply ignored.
    ...(push.image ? { richContent: { image: push.image } } : {}),
  }));

  let sent = 0;
  const dead: string[] = [];
  for (let i = 0; i < messages.length; i += CHUNK_SIZE) {
    const chunk = messages.slice(i, i + CHUNK_SIZE);
    try {
      const response = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(chunk),
      });
      const result = await response.json();
      const tickets: ExpoPushTicket[] = result.data ?? [];
      tickets.forEach((ticket, idx) => {
        if (ticket.status === "ok") sent += 1;
        else if (ticket.details?.error === "DeviceNotRegistered") dead.push(chunk[idx]!.to);
      });
    } catch (err) {
      console.error("expo push chunk failed", err);
    }
  }

  // Uninstalled apps / expired tokens: stop sending to them.
  if (dead.length > 0) await supabase.from("device_push_tokens").delete().in("expo_push_token", dead);

  return json({ sent, pruned: dead.length });
});
