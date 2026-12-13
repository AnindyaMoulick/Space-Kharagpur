import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import type { AdminMessage } from "../types";

export const adminMessagesKeys = {
  thread: (devoteeId: string) => ["admin_messages", "thread", devoteeId] as const,
  allThreads: ["admin_messages", "all_threads"] as const,
};

export async function fetchThread(devoteeId: string): Promise<AdminMessage[]> {
  const { data, error } = await supabase
    .from("admin_messages")
    .select("*")
    .eq("devotee_id", devoteeId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

/** A devotee's own thread with the admin team (or, for an admin, a specific devotee's thread). */
export function useThread(devoteeId: string | undefined) {
  return useQuery({
    queryKey: adminMessagesKeys.thread(devoteeId ?? ""),
    queryFn: () => fetchThread(devoteeId as string),
    enabled: Boolean(devoteeId),
  });
}

export interface ThreadSummary {
  devoteeId: string;
  lastMessage: AdminMessage;
  messageCount: number;
}

/**
 * Admin-only: one row per devotee who has an active thread, most recently
 * active first. RLS already restricts full-table select to admins, so this
 * naturally returns nothing for non-admins.
 */
export async function fetchAllThreads(): Promise<ThreadSummary[]> {
  const { data, error } = await supabase
    .from("admin_messages")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;

  // `data` is already newest-first, so the first message seen per devotee is
  // that devotee's most recent one.
  const summaries = new Map<string, ThreadSummary>();
  for (const message of data) {
    const existing = summaries.get(message.devotee_id);
    if (existing) {
      existing.messageCount += 1;
    } else {
      summaries.set(message.devotee_id, {
        devoteeId: message.devotee_id,
        lastMessage: message,
        messageCount: 1,
      });
    }
  }

  return Array.from(summaries.values());
}

export function useAllThreads() {
  return useQuery({ queryKey: adminMessagesKeys.allThreads, queryFn: fetchAllThreads });
}

/** Adds messages to a cached thread: no duplicates (by id), oldest first. */
export function mergeIntoThread(current: AdminMessage[] | undefined, incoming: AdminMessage[]): AdminMessage[] {
  const byId = new Map((current ?? []).map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));
}

/**
 * Live updates for one thread while `enabled` (the chat screen is open):
 * every new row in admin_messages for this devotee is added to the cached
 * thread straight away, so both sides see a message within a second or two.
 * Each time the channel (re)connects — first open, or after the internet
 * comes back — the thread is refetched to pick up anything missed. Leaving
 * the screen removes the channel.
 *
 * Needs admin_messages in the supabase_realtime publication
 * (supabase/migrations/2026-12-17-admin-messages-realtime.sql). RLS still
 * decides who receives which rows.
 */
export function useThreadRealtime(devoteeId: string | undefined, enabled: boolean) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!devoteeId || !enabled) return;
    const key = adminMessagesKeys.thread(devoteeId);
    const channel = supabase
      .channel(`admin_messages:${devoteeId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "admin_messages", filter: `devotee_id=eq.${devoteeId}` },
        (payload) => {
          queryClient.setQueryData<AdminMessage[]>(key, (current) =>
            mergeIntoThread(current, [payload.new as AdminMessage]),
          );
          queryClient.invalidateQueries({ queryKey: adminMessagesKeys.allThreads });
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") queryClient.invalidateQueries({ queryKey: key });
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [devoteeId, enabled, queryClient]);
}

/** A random v4 UUID, so a message has its final id before it's even sent. */
export function newMessageId(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * Sends one message. The caller picks the id (newMessageId) and shows the
 * message at once; a retry with the same id can never create a second copy —
 * if the first attempt did reach the server, the duplicate-key error is
 * treated as success.
 */
export function useSendAdminMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; devoteeId: string; senderId: string; message: string }) => {
      const { data, error } = await supabase
        .from("admin_messages")
        .insert({ id: input.id, devotee_id: input.devoteeId, sender_id: input.senderId, message: input.message })
        .select()
        .single();
      if (error?.code === "23505") {
        const { data: existing, error: readError } = await supabase
          .from("admin_messages")
          .select("*")
          .eq("id", input.id)
          .single();
        if (readError) throw readError;
        return existing;
      }
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData<AdminMessage[]>(adminMessagesKeys.thread(data.devotee_id), (current) =>
        mergeIntoThread(current, [data]),
      );
      queryClient.invalidateQueries({ queryKey: adminMessagesKeys.allThreads });
    },
  });
}
