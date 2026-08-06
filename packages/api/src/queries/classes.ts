import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import type { SchoolClass } from "../types";

export const classesKeys = {
  all: ["classes"] as const,
  detail: (id: string) => ["classes", id] as const,
};

export async function fetchClasses(): Promise<SchoolClass[]> {
  const { data, error } = await supabase
    .from("classes")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export function useClasses() {
  return useQuery({ queryKey: classesKeys.all, queryFn: fetchClasses });
}

export async function fetchClassById(id: string): Promise<SchoolClass> {
  const { data, error } = await supabase.from("classes").select("*").eq("id", id).single();
  if (error) throw error;
  return data;
}

export function useClass(id: string | undefined) {
  return useQuery({
    queryKey: classesKeys.detail(id ?? ""),
    queryFn: () => fetchClassById(id as string),
    enabled: Boolean(id),
  });
}

/**
 * Admin-only (classes_insert RLS is `is_admin()`). A "section" on the
 * Classes screen isn't its own table — it's just the free-text `tag` on
 * whichever class introduces it, so adding a class with a new tag is what
 * makes a new section appear as a filter chip for everyone.
 */
export function useCreateClass() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: Pick<SchoolClass, "title" | "tag" | "youtube_id">) => {
      const { data, error } = await supabase.from("classes").insert(input).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: classesKeys.all });
    },
  });
}

/** Admin-only (classes_delete RLS is `is_admin()`). */
export function useDeleteClass() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("classes").delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: classesKeys.all });
    },
  });
}
