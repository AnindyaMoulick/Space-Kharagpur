import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { functionUrl, getAccessTokenSync, supabase } from "../client";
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
 * The full-size URL for a bucket-stored darshan image — the bucket is public,
 * so this is a plain URL. `transform` uses Supabase's on-the-fly image
 * resizing (Pro-plan feature; see the deploy notes) — pass it for grid/
 * thumbnail contexts to avoid shipping full-resolution images into a
 * scrolling list. Omit it (or don't have the plan) and it just returns the
 * original.
 *
 * Only applies to rows uploaded before the Google Drive switch. Use
 * getDarshanImageSource() at call sites — it routes each row to the backend
 * that actually holds it.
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

/** Enough of a Darshan to locate its bytes, whichever backend holds them. */
export type DarshanImageRef = Pick<
  Darshan,
  "id" | "image_path" | "thumb_path" | "drive_file_id" | "drive_thumb_file_id"
>;

/**
 * What to feed an <Image>: a URL, plus headers when the request needs a
 * session.
 *
 * Two backends sit behind this:
 *
 *   * `image_path` set — the public "darshan-images" bucket, a plain URL,
 *     no headers. Every row uploaded before the Drive switch.
 *   * `drive_file_id` set — the private Drive folder, reached through the
 *     `darshan-image` edge function. The function verifies the caller's
 *     Supabase session before it fetches anything from Google, so the request
 *     has to carry the access token.
 *
 * The token goes in a header where one can be sent (expo-image on iOS and
 * Android) *and* in the query string, because on web the same component
 * renders a plain <img>, which has no way to set headers. Both are the same
 * token and the function checks them identically.
 */
export function getDarshanImageSource(
  darshan: DarshanImageRef,
  options: { variant?: "full" | "thumb" } = {},
): { uri: string; headers?: Record<string, string> } {
  const variant = options.variant ?? "full";

  if (darshan.drive_file_id) {
    const token = getAccessTokenSync();
    const params = new URLSearchParams({ id: darshan.id });
    if (variant === "thumb") params.set("variant", "thumb");
    if (token) params.set("token", token);
    return {
      uri: `${functionUrl("darshan-image")}?${params.toString()}`,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    };
  }

  if (variant === "thumb") {
    if (darshan.thumb_path) {
      return { uri: supabase.storage.from("darshan-images").getPublicUrl(darshan.thumb_path).data.publicUrl };
    }
    return { uri: darshan.image_path ? getDarshanImageUrl(darshan.image_path, { width: 400, height: 400 }) : "" };
  }

  return { uri: darshan.image_path ? getDarshanImageUrl(darshan.image_path) : "" };
}

/**
 * The best URL to show in a grid/list.
 *
 * Kept as a URL-only helper for the call sites that genuinely need a bare
 * string; anything rendering an <Image> should use getDarshanImageSource()
 * instead, which also returns the auth header native platforms can send.
 */
export function getDarshanThumbUrl(darshan: DarshanImageRef): string {
  return getDarshanImageSource(darshan, { variant: "thumb" }).uri;
}

export interface CreateDarshanInput {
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
  /** 0 → 1 as the bytes leave the device. Fires only while uploading, not while Drive is writing. */
  onProgress?: (fraction: number) => void;
}

/**
 * POSTs the image to the `darshan-drive-upload` edge function.
 *
 * XMLHttpRequest rather than fetch: fetch gives no upload progress, and a
 * darshan photo on a slow temple connection is exactly the case where a
 * progress bar is the difference between "working" and "frozen". XHR is
 * available on all three platforms (react-native implements it natively).
 */
function postDarshanUpload(input: CreateDarshanInput, token: string): Promise<Darshan> {
  const form = new FormData();
  // The Blob is given a filename so the server sees a File, not a bare blob —
  // Deno's formData() only exposes the size/type of a part that has one.
  form.append("image", input.image as Blob, "darshan.jpg");
  if (input.thumb) form.append("thumb", input.thumb as Blob, "darshan-thumb.jpg");
  form.append("darshan_date", input.darshanDate);
  form.append("slot", input.slot);
  if (input.title) form.append("title", input.title);
  if (input.caption) form.append("caption", input.caption);
  if (input.width) form.append("width", String(input.width));
  if (input.height) form.append("height", String(input.height));

  return new Promise<Darshan>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", functionUrl("darshan-drive-upload"));
    request.setRequestHeader("Authorization", `Bearer ${token}`);
    // Content-Type is deliberately not set: the runtime has to add its own
    // multipart boundary, and setting it by hand strips that.
    request.timeout = 120_000;

    request.upload.onprogress = (event) => {
      if (event.lengthComputable) input.onProgress?.(event.loaded / event.total);
    };

    request.onload = () => {
      let body: { darshan?: Darshan; error?: string } = {};
      try {
        body = JSON.parse(request.responseText);
      } catch {
        reject(new Error("The server sent back something unreadable."));
        return;
      }
      if (request.status >= 200 && request.status < 300 && body.darshan) {
        resolve(body.darshan);
      } else {
        reject(new Error(body.error ?? `Upload failed (${request.status}).`));
      }
    };

    request.onerror = () => reject(new Error("Network error — check your connection and try again."));
    request.ontimeout = () => reject(new Error("Upload timed out — try again on a better connection."));
    request.onabort = () => reject(new Error("Upload cancelled."));

    request.send(form);
  });
}

/**
 * Adds a darshan photo. Any signed-in devotee may (same rule as before — the
 * edge function checks the session, and an admin still has to publish it
 * before anyone else sees it), but the bytes now go to the temple's Google
 * Drive rather than the Supabase bucket.
 *
 * Everything about Google lives server-side: this sends the image and the
 * caller's own session token to the edge function, which authenticates to
 * Drive with credentials the app never holds. The function creates the
 * darshans row itself, and deletes whatever it uploaded if that insert fails
 * — so a failed upload leaves neither a stray file nor a half-written row.
 */
export function useCreateDarshan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateDarshanInput) => {
      const token = getAccessTokenSync() ?? (await supabase.auth.getSession()).data.session?.access_token;
      if (!token) throw new Error("You've been signed out — sign in again to upload.");
      return postDarshanUpload(input, token);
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
 * Admin can delete any darshan; a devotee can only delete their own, and only
 * while unpublished (same "still yours to take back" boundary as
 * useUpdateDarshan). Both backends are handled:
 *
 *   * Drive-stored rows go through the `darshan-drive-delete` edge function,
 *     which removes the row and then the Drive files — the app has no Google
 *     credentials, so it cannot delete the file itself.
 *   * Bucket-stored rows (pre-Drive) keep the old path: best-effort object
 *     removal, then the row delete that was actually asked for.
 */
export function useDeleteDarshan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (darshan: Darshan) => {
      if (darshan.drive_file_id) {
        const token = getAccessTokenSync() ?? (await supabase.auth.getSession()).data.session?.access_token;
        if (!token) throw new Error("You've been signed out — sign in again.");
        const response = await fetch(functionUrl("darshan-drive-delete"), {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ darshan_id: darshan.id }),
        });
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body.error ?? `Couldn't delete (${response.status}).`);
        }
        return darshan.id;
      }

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
