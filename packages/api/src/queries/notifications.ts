import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import type { Notification, NotificationType } from "../types";

export const notificationsKeys = {
  all: ["notifications"] as const,
  detail: (id: string) => ["notifications", id] as const,
};

/**
 * Throttle the client-side cleanup trigger to at most once every 6 hours per
 * app session. The DB also cleans up on insert and via pg_cron when enabled;
 * this guarantees expired notices are deleted even during quiet periods.
 */
const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000;
let lastCleanupAt = 0;

async function triggerOldNoticesCleanupIfDue(): Promise<void> {
  const now = Date.now();
  if (now - lastCleanupAt < CLEANUP_INTERVAL_MS) return;
  lastCleanupAt = now;
  try {
    await supabase.rpc("cleanup_old_notifications");
  } catch {
    // Best-effort: older live DBs before the migration still load notices cleanly.
  }
}

export async function fetchNotifications(): Promise<Notification[]> {
  await triggerOldNoticesCleanupIfDue();
  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export function useNotifications() {
  return useQuery({ queryKey: notificationsKeys.all, queryFn: fetchNotifications });
}

export async function fetchNotificationById(notificationId: string): Promise<Notification> {
  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .eq("id", notificationId)
    .single();
  if (error) throw error;
  return data;
}

export function useNotification(notificationId: string | undefined) {
  return useQuery({
    queryKey: notificationsKeys.detail(notificationId ?? ""),
    queryFn: () => fetchNotificationById(notificationId as string),
    enabled: Boolean(notificationId),
  });
}

export type ComposeLink =
  | { kind: "none" }
  | { kind: "service"; serviceId: string }
  | { kind: "yatra"; yatraId: string };

export interface ComposeNotificationInput {
  type: NotificationType;
  message: string;
  sentBy: string;
  link: ComposeLink;
  /** null/undefined = send now; a future timestamp = scheduled (UI toggle only, no execution this pass). */
  sendAt?: string | null;
}

/** Admin-only. Mirrors the DB CHECK: service_id and yatra_id can never both be set. */
export function useCreateNotification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ComposeNotificationInput) => {
      const { data, error } = await supabase
        .from("notifications")
        .insert({
          type: input.type,
          message: input.message,
          sent_by: input.sentBy,
          service_id: input.link.kind === "service" ? input.link.serviceId : null,
          yatra_id: input.link.kind === "yatra" ? input.link.yatraId : null,
          send_at: input.sendAt ?? null,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationsKeys.all });
    },
  });
}

/** Admin-only edit of an existing notification — same link/type rules as create. */
export function useUpdateNotification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string } & ComposeNotificationInput) => {
      const { data, error } = await supabase
        .from("notifications")
        .update({
          type: input.type,
          message: input.message,
          service_id: input.link.kind === "service" ? input.link.serviceId : null,
          yatra_id: input.link.kind === "yatra" ? input.link.yatraId : null,
          send_at: input.sendAt ?? null,
        })
        .eq("id", input.id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: notificationsKeys.all });
      queryClient.invalidateQueries({ queryKey: notificationsKeys.detail(data.id) });
    },
  });
}

export function useDeleteNotification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("notifications").delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationsKeys.all });
    },
  });
}
