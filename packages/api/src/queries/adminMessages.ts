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

export function useSendAdminMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { devoteeId: string; senderId: string; message: string }) => {
      const { data, error } = await supabase
        .from("admin_messages")
        .insert({ devotee_id: input.devoteeId, sender_id: input.senderId, message: input.message })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: adminMessagesKeys.thread(data.devotee_id) });
      queryClient.invalidateQueries({ queryKey: adminMessagesKeys.allThreads });
    },
  });
}
