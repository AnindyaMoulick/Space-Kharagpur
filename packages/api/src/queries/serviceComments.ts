import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import type { ServiceComment } from "../types";

export const serviceCommentsKeys = {
  byService: (serviceId: string) => ["service_comments", serviceId] as const,
};

export async function fetchServiceComments(serviceId: string): Promise<ServiceComment[]> {
  const { data, error } = await supabase
    .from("service_comments")
    .select("*")
    .eq("service_id", serviceId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

export function useServiceComments(serviceId: string | undefined) {
  return useQuery({
    queryKey: serviceCommentsKeys.byService(serviceId ?? ""),
    queryFn: () => fetchServiceComments(serviceId as string),
    enabled: Boolean(serviceId),
  });
}

export function useAddServiceComment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      serviceId: string;
      devoteeId: string;
      message: string;
      parentCommentId?: string | null;
    }) => {
      const { data, error } = await supabase
        .from("service_comments")
        .insert({
          service_id: input.serviceId,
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
      queryClient.invalidateQueries({ queryKey: serviceCommentsKeys.byService(data.service_id) });
    },
  });
}

/** Admin-only: comments are append-only, no edit — delete is the only removal path. */
export function useDeleteServiceComment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, serviceId }: { id: string; serviceId: string }) => {
      const { error } = await supabase.from("service_comments").delete().eq("id", id);
      if (error) throw error;
      return { id, serviceId };
    },
    onSuccess: ({ serviceId }) => {
      queryClient.invalidateQueries({ queryKey: serviceCommentsKeys.byService(serviceId) });
    },
  });
}
