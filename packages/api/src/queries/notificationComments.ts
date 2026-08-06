import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import type { NotificationComment } from "../types";

export const notificationCommentsKeys = {
  byNotification: (notificationId: string) => ["notification_comments", notificationId] as const,
};

export async function fetchNotificationComments(notificationId: string): Promise<NotificationComment[]> {
  const { data, error } = await supabase
    .from("notification_comments")
    .select("*")
    .eq("notification_id", notificationId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

/** Open to any authenticated devotee — not enrollment-gated, unlike service_comments. */
export function useNotificationComments(notificationId: string | undefined) {
  return useQuery({
    queryKey: notificationCommentsKeys.byNotification(notificationId ?? ""),
    queryFn: () => fetchNotificationComments(notificationId as string),
    enabled: Boolean(notificationId),
  });
}

export function useAddNotificationComment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      notificationId: string;
      devoteeId: string;
      message: string;
      parentCommentId?: string | null;
    }) => {
      const { data, error } = await supabase
        .from("notification_comments")
        .insert({
          notification_id: input.notificationId,
          devotee_id: input.devoteeId,
          message: input.message,
          parent_comment_id: input.parentCommentId ?? null,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({
        queryKey: notificationCommentsKeys.byNotification(data.notification_id),
      });
    },
  });
}

export function useDeleteNotificationComment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, notificationId }: { id: string; notificationId: string }) => {
      const { error } = await supabase.from("notification_comments").delete().eq("id", id);
      if (error) throw error;
      return { id, notificationId };
    },
    onSuccess: ({ notificationId }) => {
      queryClient.invalidateQueries({
        queryKey: notificationCommentsKeys.byNotification(notificationId),
      });
    },
  });
}
