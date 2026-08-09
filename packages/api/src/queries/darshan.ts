import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import type { Darshan, DarshanSlot } from "../types";

const ARCHIVE_PAGE_SIZE = 30;

export const darshanKeys = {
  today: (date: string) => ["darshan", "today", date] as const,
  archive: (filters: DarshanArchiveFilters) => ["darshan", "archive", filters] as const,
  detail: (id: string) => ["darshan", "detail", id] as const,
};

/** "YYYY-MM-DD" in the device's local timezone — a Darshan belongs to a calendar day, not a UTC instant. */
export function todayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export async function fetchDarshansForDate(date: string): Promise<Darshan[]> {
  const { data, error } = await supabase
    .from("darshans")
    .select("*")
    .eq("darshan_date", date)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

/** Today's published darshans (RLS already hides unpublished rows from non-admins). */
export function useTodayDarshans(date: string = todayDateString()) {
  return useQuery({ queryKey: darshanKeys.today(date), queryFn: () => fetchDarshansForDate(date) });
}

export interface DarshanArchiveFilters {
  /** Exact day, "YYYY-MM-DD". Mutually exclusive with `month` in practice (the UI offers one or the other). */
  date?: string;
  /** "YYYY-MM" — filters to that whole month. */
  month?: string;
  slot?: DarshanSlot;
}

export interface DarshanArchivePage {
  items: Darshan[];
  nextOffset: number | null;
}

export async function fetchDarshanArchivePage(
  filters: DarshanArchiveFilters,
  offset: number,
): Promise<DarshanArchivePage> {
  let query = supabase
    .from("darshans")
    .select("*")
    .order("darshan_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range(offset, offset + ARCHIVE_PAGE_SIZE - 1);

  if (filters.date) {
    query = query.eq("darshan_date", filters.date);
  } else if (filters.month) {
    // "YYYY-MM" -> [first day, first day of next month) so it works across
    // months of any length without hand-computing the last day.
    const [yearStr, monthStr] = filters.month.split("-");
    const year = Number(yearStr);
    const month = Number(monthStr);
    const from = `${filters.month}-01`;
    const nextMonth = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;
    query = query.gte("darshan_date", from).lt("darshan_date", nextMonth);
  }
  if (filters.slot) {
    query = query.eq("slot", filters.slot);
  }

  const { data, error } = await query;
  if (error) throw error;
  return {
    items: data,
    nextOffset: data.length < ARCHIVE_PAGE_SIZE ? null : offset + ARCHIVE_PAGE_SIZE,
  };
}

/** Grid of past darshans, newest first, 30 per page. */
export function useDarshanArchive(filters: DarshanArchiveFilters = {}) {
  return useInfiniteQuery({
    queryKey: darshanKeys.archive(filters),
    queryFn: ({ pageParam }) => fetchDarshanArchivePage(filters, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.nextOffset,
  });
}

export async function fetchDarshanById(id: string): Promise<Darshan> {
  const { data, error } = await supabase.from("darshans").select("*").eq("id", id).single();
  if (error) throw error;
  return data;
}

export function useDarshanById(id: string | undefined) {
  return useQuery({
    queryKey: darshanKeys.detail(id ?? ""),
    queryFn: () => fetchDarshanById(id as string),
    enabled: Boolean(id),
  });
}

/**
 * The full-size playable URL for a darshan image — the bucket is public,
 * so this is a plain URL. `transform` uses Supabase's on-the-fly image
 * resizing (Pro-plan feature; see the deploy notes) — pass it for grid/
 * thumbnail contexts to avoid shipping full-resolution images into a
 * scrolling list. Omit it (or don't have the plan) and it just returns the
 * original.
 */
export function getDarshanImageUrl(
  imagePath: string,
  transform?: { width?: number; height?: number },
): string {
  const { data } = supabase.storage.from("darshan-images").getPublicUrl(imagePath, {
    transform: transform ? { ...transform, resize: "cover" } : undefined,
  });
  return data.publicUrl;
}

/**
 * The best URL to show in a grid/list: the admin-generated `thumb_path` if
 * one exists (uploaded pre-shrunk, no transform needed), falling back to a
 * transformed request against the full image.
 */
export function getDarshanThumbUrl(darshan: Pick<Darshan, "image_path" | "thumb_path">): string {
  if (darshan.thumb_path) {
    return supabase.storage.from("darshan-images").getPublicUrl(darshan.thumb_path).data.publicUrl;
  }
  return getDarshanImageUrl(darshan.image_path, { width: 400, height: 400 });
}

/**
 * Any signed-in devotee can add a darshan (darshans_insert RLS just checks
 * auth.uid() is not null and created_by = auth.uid(), not is_admin()) — an
 * admin still has to publish it before anyone else sees it (see
 * useUpdateDarshan). Upload path is "{devoteeId}/{date}/{slot}-{stamp}.jpg"
 * so the storage bucket's owner-scoped policies (darshan_images_owner_*)
 * can check the leading folder segment against auth.uid(), same trick the
 * "avatars" bucket uses.
 */
export function useCreateDarshan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      devoteeId: string;
      darshanDate: string;
      slot: DarshanSlot;
      title: string | null;
      caption: string | null;
      image: Blob;
      imageContentType: string;
      thumb?: Blob;
      thumbContentType?: string;
      width?: number;
      height?: number;
    }) => {
      const stamp = Date.now();
      const pathPrefix = `${input.devoteeId}/${input.darshanDate}`;
      const imagePath = `${pathPrefix}/${input.slot}-${stamp}.jpg`;
      const { error: imageUploadError } = await supabase.storage
        .from("darshan-images")
        .upload(imagePath, input.image, { contentType: input.imageContentType });
      if (imageUploadError) throw imageUploadError;

      let thumbPath: string | null = null;
      if (input.thumb) {
        thumbPath = `${pathPrefix}/${input.slot}-${stamp}-thumb.jpg`;
        const { error: thumbUploadError } = await supabase.storage
          .from("darshan-images")
          .upload(thumbPath, input.thumb, { contentType: input.thumbContentType ?? "image/jpeg" });
        if (thumbUploadError) throw thumbUploadError;
      }

      const { data, error } = await supabase
        .from("darshans")
        .insert({
          darshan_date: input.darshanDate,
          slot: input.slot,
          title: input.title,
          caption: input.caption,
          image_path: imagePath,
          thumb_path: thumbPath,
          width: input.width ?? null,
          height: input.height ?? null,
          created_by: input.devoteeId,
          is_published: false,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: darshanKeys.today(data.darshan_date) });
      queryClient.invalidateQueries({ queryKey: ["darshan", "archive"] });
    },
  });
}

/**
 * Publish/unpublish toggle and caption/title edits go through here. Admin
 * can update any darshan; a devotee can only update their own, and only
 * while it's still unpublished (darshans_update RLS) — once published, a
 * submission is "official" and locked to admin.
 */
export function useUpdateDarshan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      input: { id: string } & Partial<Pick<Darshan, "title" | "caption" | "is_published">>,
    ) => {
      const { id, ...changes } = input;
      const { data, error } = await supabase.from("darshans").update(changes).eq("id", id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: darshanKeys.detail(data.id) });
      queryClient.invalidateQueries({ queryKey: darshanKeys.today(data.darshan_date) });
      queryClient.invalidateQueries({ queryKey: ["darshan", "archive"] });
    },
  });
}

/**
 * Admin can delete any darshan; a devotee can only delete their own,
 * and only while unpublished (darshans_delete RLS — same "still yours to
 * take back" boundary as useUpdateDarshan). Removes the storage objects
 * first on a best-effort basis — same reasoning as useDeleteAudioTrack: a
 * storage hiccup shouldn't block the row delete that was actually asked for.
 */
export function useDeleteDarshan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (darshan: Darshan) => {
      const paths = [darshan.image_path, darshan.thumb_path].filter((p): p is string => Boolean(p));
      try {
        await supabase.storage.from("darshan-images").remove(paths);
      } catch {
        // best-effort cleanup only — the row delete below is what matters
      }
      const { error } = await supabase.from("darshans").delete().eq("id", darshan.id);
      if (error) throw error;
      return darshan.id;
    },
    onSuccess: (_id, darshan) => {
      queryClient.invalidateQueries({ queryKey: darshanKeys.today(darshan.darshan_date) });
      queryClient.invalidateQueries({ queryKey: ["darshan", "archive"] });
    },
  });
}
