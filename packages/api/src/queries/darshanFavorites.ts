import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import type { Darshan } from "../types";

export const darshanFavoritesKeys = {
  ids: (devoteeId: string) => ["darshan_favorites", "ids", devoteeId] as const,
  list: (devoteeId: string) => ["darshan_favorites", "list", devoteeId] as const,
};

/**
 * Just the favorited darshan ids, for cheap "is this heart filled?" lookups
 * across a whole grid — the favorites screen itself uses useFavoriteDarshans
 * below instead, which needs the full rows.
 *
 * Returns (and caches) a plain string[], not a Set — the root layout
 * persists the query cache to AsyncStorage via JSON.stringify (see
 * _layout.tsx), which silently turns a Set into `{}` on write with no
 * error, and `{}.has` then throws at read time after an app restart. Any
 * query whose data reaches a component has to stay JSON-round-trippable
 * for the same reason, not just this one. useFavoriteIds converts to a
 * Set via `select` — that runs after the cache read, so the Set only ever
 * exists in memory, never in the persisted payload.
 */
export async function fetchFavoriteIds(devoteeId: string): Promise<string[]> {
  const { data, error } = await supabase.from("darshan_favorites").select("darshan_id").eq("devotee_id", devoteeId);
  if (error) throw error;
  return data.map((row) => row.darshan_id);
}

export function useFavoriteIds(devoteeId: string | undefined) {
  return useQuery({
    queryKey: darshanFavoritesKeys.ids(devoteeId ?? ""),
    queryFn: () => fetchFavoriteIds(devoteeId as string),
    enabled: Boolean(devoteeId),
    select: (ids) => new Set(ids),
  });
}

/**
 * The devotee's favorited darshans, newest-favorited first, for the
 * /darshan/favorites grid. Two queries + a client-side join rather than a
 * PostgREST embed — same fetch-then-join pattern the rest of this file
 * (and audio.ts/classes.ts) uses, and sidesteps needing real foreign-key
 * `Relationships` entries in the generated Database type, which every
 * table here currently leaves as `[]`.
 */
export async function fetchFavoriteDarshans(devoteeId: string): Promise<Darshan[]> {
  const { data: favorites, error: favoritesError } = await supabase
    .from("darshan_favorites")
    .select("darshan_id, created_at")
    .eq("devotee_id", devoteeId)
    .order("created_at", { ascending: false });
  if (favoritesError) throw favoritesError;
  if (favorites.length === 0) return [];

  const { data: darshans, error: darshansError } = await supabase
    .from("darshans")
    .select("*")
    .in(
      "id",
      favorites.map((f) => f.darshan_id),
    );
  if (darshansError) throw darshansError;

  const darshanById = new Map(darshans.map((d) => [d.id, d]));
  // Re-apply the favorites' own order (newest-favorited first) — the `in()`
  // query above doesn't preserve it. Drops any favorite whose darshan got
  // hard-deleted out from under it.
  return favorites.map((f) => darshanById.get(f.darshan_id)).filter((d): d is Darshan => d !== undefined);
}

export function useFavoriteDarshans(devoteeId: string | undefined) {
  return useQuery({
    queryKey: darshanFavoritesKeys.list(devoteeId ?? ""),
    queryFn: () => fetchFavoriteDarshans(devoteeId as string),
    enabled: Boolean(devoteeId),
  });
}

/**
 * Optimistic favorite/unfavorite — the heart flips instantly, before the
 * round trip completes, and rolls back on error. Updates both the id-set
 * cache (grid hearts) and the full-list cache (favorites screen) so
 * neither goes stale relative to the other.
 */
export function useToggleFavorite(devoteeId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { darshan: Darshan; isFavorited: boolean }) => {
      if (!devoteeId) throw new Error("Not signed in");
      if (input.isFavorited) {
        const { error } = await supabase
          .from("darshan_favorites")
          .delete()
          .eq("devotee_id", devoteeId)
          .eq("darshan_id", input.darshan.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("darshan_favorites")
          .insert({ devotee_id: devoteeId, darshan_id: input.darshan.id });
        if (error) throw error;
      }
      return input;
    },
    onMutate: async ({ darshan, isFavorited }) => {
      if (!devoteeId) return undefined;
      const idsKey = darshanFavoritesKeys.ids(devoteeId);
      const listKey = darshanFavoritesKeys.list(devoteeId);
      await Promise.all([
        queryClient.cancelQueries({ queryKey: idsKey }),
        queryClient.cancelQueries({ queryKey: listKey }),
      ]);

      // Raw cache shape is string[] (see fetchFavoriteIds) — Set only
      // exists after useFavoriteIds' `select` runs, so read/write the
      // cache as an array here too, not a Set.
      const previousIds = queryClient.getQueryData<string[]>(idsKey);
      const previousList = queryClient.getQueryData<Darshan[]>(listKey);

      queryClient.setQueryData<string[]>(idsKey, (current) => {
        const ids = current ?? previousIds ?? [];
        return isFavorited ? ids.filter((id) => id !== darshan.id) : [...ids, darshan.id];
      });
      queryClient.setQueryData<Darshan[]>(listKey, (current) => {
        const list = current ?? previousList ?? [];
        return isFavorited ? list.filter((d) => d.id !== darshan.id) : [darshan, ...list];
      });

      return { previousIds, previousList, idsKey, listKey };
    },
    onError: (_error, _input, context) => {
      if (!context) return;
      queryClient.setQueryData(context.idsKey, context.previousIds);
      queryClient.setQueryData(context.listKey, context.previousList);
    },
    onSettled: () => {
      if (!devoteeId) return;
      queryClient.invalidateQueries({ queryKey: darshanFavoritesKeys.ids(devoteeId) });
      queryClient.invalidateQueries({ queryKey: darshanFavoritesKeys.list(devoteeId) });
    },
  });
}
