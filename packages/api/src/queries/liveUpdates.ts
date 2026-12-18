import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { focusManager, useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { supabase } from "../client";

/**
 * Which cached queries show data from each table. A change to the table
 * invalidates every query whose key starts with one of these prefixes:
 * the ones on screen refetch at once, the rest when next opened.
 */
const TABLE_QUERY_PREFIXES: Record<string, QueryKey[]> = {
  services: [["services"], ["service_volunteers"]],
  service_volunteers: [["service_volunteers"], ["services"]],
  service_comments: [["service_comments"]],
  daily_sevas: [["daily_sevas"]],
  daily_seva_bookings: [["daily_sevas"]],
  classes: [["classes"], ["class_sections"]],
  class_sections: [["class_sections"], ["classes"]],
  audio_folders: [["audio_folders"]],
  audio_tracks: [["audio_tracks"], ["audio_folders"]],
  notifications: [["notifications"]],
  notification_comments: [["notification_comments"]],
  announcements: [["announcements"]],
  home_events: [["home-events"]],
  programs: [["programs"]],
  darshan_albums: [["darshan"]],
  darshan_daily_links: [["darshan"]],
  darshan_likes: [["darshan"]],
  events: [["events"], ["public-form"]],
  forms: [["forms"], ["events"], ["public-form"]],
  app_settings: [["app-settings"], ["public-form"]],
  seva_types: [["events"], ["public-form"]],
  event_seva: [["events"], ["public-form"]],
  registrations: [["events"], ["forms"]],
  feedback_responses: [["events"], ["forms"]],
  // ["forms"]: the response viewer marks who has had prasad.
  check_ins: [["events"], ["forms"]],
  yatras: [["yatras"]],
  family_links: [["yatras"]],
  yatra_registrations: [["yatras"]],
  yatra_rooms: [["yatras"]],
  room_assignments: [["yatras"]],
  train_tickets: [["yatras"]],
  ticket_passengers: [["yatras"]],
  vaishnava_events: [["vaishnava-calendar"]],
};

/** What a push notification's `data.type` is about, as a table name. */
const PUSH_TYPE_TABLES: Record<string, string[]> = {
  notice: ["notifications"],
  announcement: ["announcements"],
  event: ["home_events"],
  program: ["programs"],
  seva: ["services"],
  daily_seva: ["daily_sevas"],
  chat: [],
};

const pending = new Set<string>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;

/** Refetch everything that shows these tables. Bursts are batched (100 ms). */
export function refreshTables(queryClient: QueryClient, tables: readonly string[]) {
  for (const t of tables) pending.add(t);
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    const prefixes = new Map<string, QueryKey>();
    for (const t of pending) {
      for (const key of TABLE_QUERY_PREFIXES[t] ?? []) prefixes.set(JSON.stringify(key), key);
    }
    pending.clear();
    for (const key of prefixes.values()) queryClient.invalidateQueries({ queryKey: key });
  }, 100);
}

/** Refetch what a just-arrived push notification is about. */
export function refreshForPush(queryClient: QueryClient, type: string | undefined) {
  if (type && PUSH_TYPE_TABLES[type]) refreshTables(queryClient, PUSH_TYPE_TABLES[type]);
}

/** Every table we listen for. */
function allTables() {
  return Object.keys(TABLE_QUERY_PREFIXES);
}

/**
 * Keeps every screen current without restarting the app:
 *
 * - Listens to the 'live-updates' Realtime broadcast that the database sends
 *   on any change to app content (supabase/migrations/
 *   2026-12-18-seva-push-and-live-updates.sql) and refetches what shows
 *   that table — on screen within about a second.
 * - Tells React Query when the app returns from the background, so screens
 *   refetch then too (React Native has no window focus event of its own).
 * - After the Realtime connection (re)joins, refetches everything once, in
 *   case changes were missed while it was down.
 *
 * Mount once, inside the QueryClientProvider, while signed in.
 */
export function useLiveUpdates(enabled: boolean) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (Platform.OS === "web") return;
    const subscription = AppState.addEventListener("change", (state) => {
      focusManager.setFocused(state === "active");
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let joinedBefore = false;
    const channel = supabase
      .channel("live-updates")
      .on("broadcast", { event: "change" }, ({ payload }) => {
        const table = (payload as { table?: string } | undefined)?.table;
        if (table) refreshTables(queryClient, [table]);
      })
      .subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        // A rejoin after a dropped connection: catch up on anything missed.
        if (joinedBefore) refreshTables(queryClient, allTables());
        joinedBefore = true;
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [enabled, queryClient]);
}
