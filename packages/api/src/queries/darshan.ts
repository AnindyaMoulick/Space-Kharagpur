import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import { useSession } from "./auth";
import type { DarshanAlbum, DarshanDailyLink, DarshanLike } from "../types";

/**
 * Deity Darshan metadata & likes (Google Drive photo storage only).
 *
 * Every darshan photograph lives in Google Drive — NO Supabase Storage bucket
 * is used. Postgres stores only:
 *   - `darshan_albums`: festival / featured albums linked to Google Drive folders
 *   - `darshan_daily_links`: optional per-date Drive folder overrides / captions
 *   - `darshan_likes`: per-devotee likes keyed by Google Drive `drive_file_id`
 *
 * Writes to `darshan_albums` and `darshan_daily_links` require `manage_darshan`
 * (enforced by RLS). Likes are scoped to `devotee_id = auth.uid()`.
 */

export const darshanKeys = {
  all: ["darshan"] as const,
  albums: ["darshan", "albums"] as const,
  albumByFestival: (festivalId: string) => ["darshan", "albums", "festival", festivalId] as const,
  dailyLinks: ["darshan", "daily-links"] as const,
  dailyLink: (date: string) => ["darshan", "daily-links", date] as const,
  likeCountsAll: ["darshan", "like-counts"] as const,
  likeCounts: (fileIdsKey: string) => ["darshan", "like-counts", fileIdsKey] as const,
  myLikes: (userId: string) => ["darshan", "likes", userId] as const,
};

/** PostgREST / Postgres codes returned when the migration hasn't been applied yet. */
function isMissingRelation(error: { code?: string } | null | undefined): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205" || error?.code === "PGRST202";
}

function toError(error: { message?: string; details?: string | null; hint?: string | null }): Error {
  const parts = [error.message, error.details, error.hint].filter(Boolean);
  return new Error(parts.length > 0 ? parts.join(" — ") : "The database refused the change.");
}

/** Generate a clean URL/query-safe festival slug from an album title. */
export function toFestivalSlug(title: string): string {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || `festival-${Date.now()}`;
}

// ---------------------------------------------------------------------------
// Queries: Festival Albums, Optional Daily Folder Links & Drive Photo Likes
// ---------------------------------------------------------------------------

/** All festival / featured darshan albums, ordered by sort_order then festival_date desc. */
export function useDarshanAlbums() {
  return useQuery({
    queryKey: darshanKeys.albums,
    queryFn: async (): Promise<DarshanAlbum[]> => {
      const { data, error } = await supabase
        .from("darshan_albums")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("festival_date", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false });
      if (error) {
        if (isMissingRelation(error)) return [];
        throw toError(error);
      }
      return data ?? [];
    },
    staleTime: 60 * 1000,
  });
}

/** Look up a festival album directly by its festival_id slug. */
export function useDarshanAlbumByFestival(festivalId: string | null | undefined) {
  return useQuery({
    queryKey: darshanKeys.albumByFestival(festivalId ?? ""),
    queryFn: async (): Promise<DarshanAlbum | null> => {
      const { data, error } = await supabase
        .from("darshan_albums")
        .select("*")
        .eq("festival_id", festivalId!)
        .maybeSingle();
      if (error) {
        if (isMissingRelation(error)) return null;
        throw toError(error);
      }
      return data;
    },
    enabled: Boolean(festivalId),
    staleTime: 60 * 1000,
  });
}

/** All optional per-date Google Drive folder links, newest date first. */
export function useDarshanDailyLinks() {
  return useQuery({
    queryKey: darshanKeys.dailyLinks,
    queryFn: async (): Promise<DarshanDailyLink[]> => {
      const { data, error } = await supabase
        .from("darshan_daily_links")
        .select("*")
        .order("darshan_date", { ascending: false });
      if (error) {
        if (isMissingRelation(error)) return [];
        throw toError(error);
      }
      return data ?? [];
    },
    staleTime: 60 * 1000,
  });
}

/** Optional Google Drive folder / caption link for a specific YYYY-MM-DD date. */
export function useDarshanDailyLink(date: string) {
  return useQuery({
    queryKey: darshanKeys.dailyLink(date),
    queryFn: async (): Promise<DarshanDailyLink | null> => {
      const { data, error } = await supabase
        .from("darshan_daily_links")
        .select("*")
        .eq("darshan_date", date)
        .maybeSingle();
      if (error) {
        if (isMissingRelation(error)) return null;
        throw toError(error);
      }
      return data;
    },
    enabled: /^\d{4}-\d{2}-\d{2}$/.test(date),
    staleTime: 60 * 1000,
  });
}

/** Global like counts across all devotees for a set of Google Drive file IDs. */
export function useDarshanLikeCounts(fileIds: readonly string[]) {
  const uniqueSorted = Array.from(new Set(fileIds.filter(Boolean))).sort();
  const key = uniqueSorted.join(",");
  return useQuery({
    queryKey: darshanKeys.likeCounts(key),
    queryFn: async (): Promise<Record<string, number>> => {
      if (uniqueSorted.length === 0) return {};
      const { data, error } = await supabase.rpc("darshan_like_counts", { file_ids: uniqueSorted });
      if (error) {
        if (isMissingRelation(error)) return {};
        throw toError(error);
      }
      const map: Record<string, number> = {};
      for (const row of data ?? []) {
        map[row.drive_file_id] = Number(row.likes_count) || 0;
      }
      return map;
    },
    enabled: uniqueSorted.length > 0,
    staleTime: 30 * 1000,
  });
}

/**
 * Current devotee's liked Google Drive darshan photos (plain array — never a
 * Set so TanStack Query's AsyncStorage persister serializes it cleanly),
 * ordered newest liked first.
 */
export function useMyDarshanLikes() {
  const { session } = useSession();
  const userId = session?.user.id ?? "";
  return useQuery({
    queryKey: darshanKeys.myLikes(userId),
    queryFn: async (): Promise<DarshanLike[]> => {
      const { data, error } = await supabase
        .from("darshan_likes")
        .select("*")
        .eq("devotee_id", userId)
        .order("created_at", { ascending: false });
      if (error) {
        if (isMissingRelation(error)) return [];
        throw toError(error);
      }
      return data ?? [];
    },
    enabled: Boolean(userId),
    staleTime: 60 * 1000,
  });
}

// ---------------------------------------------------------------------------
// Mutations: Likes (all devotees) & Admin Drive-Link Management (manage_darshan)
// ---------------------------------------------------------------------------

export type ToggleDarshanLikeInput = {
  driveFileId: string;
  liked: boolean;
  darshanDate?: string | null;
  albumId?: string | null;
  photoName?: string | null;
};

/** Optimistically toggles like/unlike on a Google Drive darshan photo. */
export function useToggleDarshanLike() {
  const queryClient = useQueryClient();
  const { session } = useSession();
  const userId = session?.user.id ?? "";

  return useMutation({
    mutationFn: async (input: ToggleDarshanLikeInput) => {
      if (!userId) throw new Error("Sign in to like darshans.");
      if (input.liked) {
        const { error } = await supabase
          .from("darshan_likes")
          .delete()
          .eq("devotee_id", userId)
          .eq("drive_file_id", input.driveFileId);
        if (error) throw toError(error);
      } else {
        const { error } = await supabase.from("darshan_likes").upsert(
          {
            devotee_id: userId,
            drive_file_id: input.driveFileId,
            darshan_date: input.darshanDate ?? null,
            album_id: input.albumId ?? null,
            photo_name: input.photoName ?? null,
          },
          { onConflict: "devotee_id,drive_file_id", ignoreDuplicates: true },
        );
        if (error) throw toError(error);
      }
      return { driveFileId: input.driveFileId, nextLiked: !input.liked };
    },
    onMutate: async (input) => {
      if (!userId) return;
      await queryClient.cancelQueries({ queryKey: darshanKeys.myLikes(userId) });
      await queryClient.cancelQueries({ queryKey: darshanKeys.likeCountsAll });

      const prevLikes = queryClient.getQueryData<DarshanLike[]>(darshanKeys.myLikes(userId));
      const delta = input.liked ? -1 : 1;

      queryClient.setQueryData<DarshanLike[]>(darshanKeys.myLikes(userId), (old = []) => {
        if (input.liked) return old.filter((l) => l.drive_file_id !== input.driveFileId);
        if (old.some((l) => l.drive_file_id === input.driveFileId)) return old;
        return [
          {
            devotee_id: userId,
            drive_file_id: input.driveFileId,
            darshan_date: input.darshanDate ?? null,
            album_id: input.albumId ?? null,
            photo_name: input.photoName ?? null,
            created_at: new Date().toISOString(),
          },
          ...old,
        ];
      });

      queryClient.setQueriesData<Record<string, number>>(
        { queryKey: darshanKeys.likeCountsAll },
        (old) => {
          if (!old) return old;
          const current = old[input.driveFileId] ?? 0;
          return { ...old, [input.driveFileId]: Math.max(0, current + delta) };
        },
      );

      return { prevLikes };
    },
    onError: (_err, _vars, ctx) => {
      if (userId && ctx?.prevLikes) {
        queryClient.setQueryData(darshanKeys.myLikes(userId), ctx.prevLikes);
      }
      queryClient.invalidateQueries({ queryKey: darshanKeys.likeCountsAll });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: darshanKeys.likeCountsAll });
      if (userId) queryClient.invalidateQueries({ queryKey: darshanKeys.myLikes(userId) });
    },
  });
}

export type SaveDarshanAlbumInput = {
  existing?: DarshanAlbum;
  title: string;
  description: string;
  festivalDate: string | null;
  festivalId?: string | null;
  driveFolderId: string;
  coverDriveFileId?: string | null;
  badgeLabel?: string;
  isFeatured: boolean;
  sortOrder?: number;
};

/** Create or update a Google-Drive-backed festival/featured album. Requires manage_darshan. */
export function useSaveDarshanAlbum() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SaveDarshanAlbumInput): Promise<DarshanAlbum> => {
      const trimmedTitle = input.title.trim();
      const festivalId = input.festivalId?.trim() || input.existing?.festival_id || toFestivalSlug(trimmedTitle);
      const fields = {
        title: trimmedTitle,
        festival_id: festivalId,
        description: input.description.trim(),
        festival_date: input.festivalDate,
        drive_folder_id: input.driveFolderId.trim(),
        cover_drive_file_id: input.coverDriveFileId?.trim() || null,
        badge_label: input.badgeLabel?.trim() || "Deity Darshan",
        is_featured: input.isFeatured,
        sort_order: input.sortOrder ?? input.existing?.sort_order ?? 0,
      };

      const query = input.existing
        ? supabase.from("darshan_albums").update(fields).eq("id", input.existing.id).select().single()
        : supabase.from("darshan_albums").insert(fields).select().single();

      const { data, error } = await query;
      if (error) throw toError(error);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: darshanKeys.all });
    },
  });
}

/** Delete a festival album metadata record (leaves Google Drive files untouched). Requires manage_darshan. */
export function useDeleteDarshanAlbum() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (album: DarshanAlbum) => {
      const { error } = await supabase.from("darshan_albums").delete().eq("id", album.id);
      if (error) throw toError(error);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: darshanKeys.all });
    },
  });
}

export type SaveDarshanDailyLinkInput = {
  /** YYYY-MM-DD (IST). */
  darshanDate: string;
  driveFolderId: string;
  title?: string | null;
  caption?: string | null;
};

/** Link or update a daily Google Drive folder & optional title/caption for a date. Requires manage_darshan. */
export function useSaveDarshanDailyLink() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SaveDarshanDailyLinkInput): Promise<DarshanDailyLink> => {
      const { data, error } = await supabase
        .from("darshan_daily_links")
        .upsert(
          {
            darshan_date: input.darshanDate,
            drive_folder_id: input.driveFolderId.trim(),
            title: input.title?.trim() || null,
            caption: input.caption?.trim() || null,
          },
          { onConflict: "darshan_date" },
        )
        .select()
        .single();
      if (error) throw toError(error);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: darshanKeys.all });
    },
  });
}

/** Remove an optional daily folder link (falls back to auto YYYY-MM-DD folder in Drive). Requires manage_darshan. */
export function useDeleteDarshanDailyLink() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (darshanDate: string) => {
      const { error } = await supabase.from("darshan_daily_links").delete().eq("darshan_date", darshanDate);
      if (error) throw toError(error);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: darshanKeys.all });
    },
  });
}
