import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import type { ClassKind, SchoolClass } from "../types";

export const classesKeys = {
  all: ["classes"] as const,
  byKind: (kind: ClassKind | "all") => ["classes", "kind", kind] as const,
  detail: (id: string) => ["classes", id] as const,
};

/**
 * Ordered by when YouTube published the video, not when the row was
 * created: a sync run inserts a whole batch at one timestamp, so
 * created_at would order them arbitrarily among themselves. Rows that
 * predate the sync fall back to created_at (the migration backfilled
 * youtube_published_at from it, so in practice this is only a guard).
 */
export async function fetchClasses(kind?: ClassKind): Promise<SchoolClass[]> {
  let query = supabase.from("classes").select("*");
  if (kind) query = query.eq("kind", kind);

  const { data, error } = await query
    .order("youtube_published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

/** Omit `kind` for every class regardless of tab. */
export function useClasses(kind?: ClassKind) {
  return useQuery({
    queryKey: classesKeys.byKind(kind ?? "all"),
    queryFn: () => fetchClasses(kind),
  });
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
    mutationFn: async (
      input: Pick<SchoolClass, "title" | "tag" | "youtube_id"> & { kind?: ClassKind },
    ) => {
      const { kind = "video", ...rest } = input;
      const { data, error } = await supabase
        .from("classes")
        // source stays 'manual' (the column default) so the sync's
        // ignore-duplicates upsert never overwrites a hand-curated row.
        .insert({ ...rest, kind })
        .select()
        .single();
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
