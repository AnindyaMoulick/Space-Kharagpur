import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import type { Chapter, ClassSection, ClassSectionOverview, SchoolClass } from "../types";

export const classesKeys = {
  all: ["classes"] as const,
  detail: (id: string) => ["classes", id] as const,
  /** One section's videos; `null` is the unsorted bucket. */
  section: (sectionId: string | null) => ["classes", "section", sectionId ?? "__unsorted__"] as const,
  sections: ["class_sections"] as const,
  overview: ["class_sections", "overview"] as const,
  search: (query: string) => ["classes", "search", query] as const,
};

/** Videos per page on a section screen. */
const SECTION_PAGE_SIZE = 20;

/**
 * Every column except the generated `search_tsv`, which `select("*")` would
 * drag back on every row — the whole title and description re-tokenised,
 * useful to Postgres and to nobody here. Spelled out rather than excluded
 * because PostgREST has no "all but this one".
 */
const CLASS_COLUMNS =
  "id, title, category, section_id, position, youtube_id, source, hidden, created_by, created_at, updated_at, description, duration_s, thumb_url, view_count, published_at, is_short, notified, chapters_auto, chapters_manual, removed_at";

// ---------------------------------------------------------------------
// YouTube helpers — shared so every screen derives the same URLs from an id
// ---------------------------------------------------------------------

/**
 * Accepts a full YouTube URL (watch/shorts/youtu.be/embed, with or without
 * extra query parameters) or a bare 11-character video id, and returns just
 * the id. Null if nothing recognisable was found.
 */
export function extractYoutubeId(input: string): string | null {
  const trimmed = input.trim();
  const urlMatch =
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|live\/|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/.exec(trimmed);
  if (urlMatch) return urlMatch[1] ?? null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  return null;
}

/**
 * Thumbnails aren't stored — YouTube serves one per video id at a stable
 * URL, so a column holding it would only be a copy that can go stale.
 * "hq" (480x360) is the largest size guaranteed to exist for every video.
 */
export function youtubeThumbnailUrl(youtubeId: string): string {
  return `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`;
}

export function youtubeWatchUrl(youtubeId: string): string {
  return `https://www.youtube.com/watch?v=${youtubeId}`;
}

// ---------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------

export async function fetchClassSections(): Promise<ClassSection[]> {
  const { data, error } = await supabase
    .from("class_sections")
    .select("*")
    .order("category", { ascending: true })
    .order("position", { ascending: true })
    .order("name", { ascending: true });
  if (error) throw error;
  return data;
}

/** Every section, ordered the way the Video screen groups them. Small table — fetched whole. */
export function useClassSections() {
  return useQuery({ queryKey: classesKeys.sections, queryFn: fetchClassSections });
}

/**
 * Video counts and cover thumbnails for every section in one round trip
 * (the class_section_overview() function), so the browse screen never has
 * to pull the class rows themselves just to show "12 videos".
 */
export async function fetchClassSectionOverview(): Promise<ClassSectionOverview[]> {
  const { data, error } = await supabase.rpc("class_section_overview");
  if (error) throw error;
  return data ?? [];
}

export function useClassSectionOverview() {
  return useQuery({ queryKey: classesKeys.overview, queryFn: fetchClassSectionOverview });
}

export type ClassSectionInput = Pick<ClassSection, "name" | "category"> &
  Partial<Pick<ClassSection, "position" | "youtube_playlist_id">>;

/**
 * Admin-only (class_sections_insert is `is_admin()`).
 *
 * `youtube_playlist_id` is what makes a section fill itself: the
 * sync-youtube function walks each section that carries one and files that
 * playlist's videos into it. Leave it null for a hand-curated section.
 */
export function useCreateClassSection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ClassSectionInput) => {
      const { data, error } = await supabase
        .from("class_sections")
        .insert({
          name: input.name,
          category: input.category,
          position: input.position ?? 0,
          youtube_playlist_id: input.youtube_playlist_id ?? null,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: classesKeys.sections });
    },
  });
}

/**
 * Admin-only. Changing a section's category re-files its videos too — the
 * category on a class mirrors its section, and leaving them disagreeing
 * would put the same video under two headings.
 */
export function useUpdateClassSection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...changes }: { id: string } & Partial<ClassSectionInput>) => {
      const { data, error } = await supabase
        .from("class_sections")
        .update({ ...changes, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;

      if (changes.category) {
        const { error: reFileError } = await supabase
          .from("classes")
          .update({ category: changes.category, updated_at: new Date().toISOString() })
          .eq("section_id", id);
        if (reFileError) throw reFileError;
      }
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: classesKeys.sections });
      queryClient.invalidateQueries({ queryKey: classesKeys.all });
    },
  });
}

/**
 * Admin-only. The videos survive: classes.section_id is `on delete set
 * null`, so they drop into "Unsorted" rather than disappearing — deleting a
 * section is a filing decision, not a way to remove content. Their category
 * is cleared to match, since it was the section's.
 */
export function useDeleteClassSection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error: clearError } = await supabase
        .from("classes")
        .update({ category: null, updated_at: new Date().toISOString() })
        .eq("section_id", id);
      if (clearError) throw clearError;

      const { error } = await supabase.from("class_sections").delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: classesKeys.sections });
      queryClient.invalidateQueries({ queryKey: classesKeys.all });
    },
  });
}

// ---------------------------------------------------------------------
// Videos
// ---------------------------------------------------------------------

async function fetchSectionClassesPage(
  sectionId: string | null,
  offset: number,
): Promise<{ items: SchoolClass[]; nextOffset: number | null }> {
  let query = supabase
    .from("classes")
    .select(CLASS_COLUMNS)
    .eq("hidden", false)
    // Shorts are on the channel but are not classes. Filtered on their own
    // flag, never on `hidden` — that one means "an admin deleted this".
    .eq("is_short", false)
    // And a video the channel no longer lists is a third thing again.
    .is("removed_at", null)
    // position first so an admin's ordering wins, then newest first — which
    // is the whole ordering for a synced section, where every position is 0
    // and created_at is the video's YouTube publish time.
    .order("position", { ascending: true })
    .order("created_at", { ascending: false })
    .range(offset, offset + SECTION_PAGE_SIZE - 1);

  query = sectionId === null ? query.is("section_id", null) : query.eq("section_id", sectionId);

  const { data, error } = await query;
  if (error) throw error;
  return {
    items: data,
    nextOffset: data.length < SECTION_PAGE_SIZE ? null : offset + SECTION_PAGE_SIZE,
  };
}

/**
 * One section's videos, 20 at a time. Paginated rather than "fetch them all
 * and filter" precisely because the YouTube channel keeps growing — the app
 * only ever holds the pages someone actually scrolled to.
 *
 * Pass null for the unsorted bucket: synced videos that aren't in any
 * playlist-mapped section yet. `enabled: false` holds the query off while
 * the caller is still resolving which section it wants — null is a real
 * section here, so "not known yet" can't be expressed by the id alone.
 */
export function useSectionClasses(sectionId: string | null, options?: { enabled?: boolean }) {
  return useInfiniteQuery({
    queryKey: classesKeys.section(sectionId),
    queryFn: ({ pageParam }) => fetchSectionClassesPage(sectionId, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.nextOffset,
    enabled: options?.enabled ?? true,
  });
}

export async function fetchClassById(id: string): Promise<SchoolClass> {
  const { data, error } = await supabase.from("classes").select(CLASS_COLUMNS).eq("id", id).single();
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
 * Title and description, across every section and Unsorted at once,
 * Shorts and admin-deleted rows excluded, best match first and newest
 * within equal rank. Capped at 50 by the function itself.
 *
 * Only runs once someone has actually typed: an empty box is the browse
 * screen, not a search for everything.
 */
export async function searchClasses(query: string): Promise<SchoolClass[]> {
  const { data, error } = await supabase.rpc("search_classes", { q: query });
  if (error) throw error;
  return data ?? [];
}

export function useClassSearch(query: string) {
  const trimmed = query.trim();
  return useQuery({
    queryKey: classesKeys.search(trimmed),
    queryFn: () => searchClasses(trimmed),
    enabled: trimmed.length > 0,
    // The channel doesn't change while someone types; re-running the same
    // query on every keystroke that lands back on a previous prefix would
    // be a round trip for an answer already in the cache.
    staleTime: 60_000,
  });
}

export type ClassInput = {
  title: string;
  category: string | null;
  section_id: string | null;
  youtube_id: string;
  position?: number;
  /**
   * An admin's chapters. Null clears the override and hands the scrubber
   * back to whatever the sync parsed out of the description — which is why
   * this is nullable rather than defaulting to an empty array.
   */
  chapters_manual?: Chapter[] | null;
};

/**
 * Admin-only (classes_insert is `is_admin() and created_by = auth.uid()`),
 * which is why created_by is required rather than optional — an insert
 * without it is rejected by the database outright.
 *
 * This is the hand-entry path that sits alongside the channel sync: the
 * sync fills playlist-mapped sections on its own, this is for putting one
 * specific video in one specific section deliberately.
 */
export function useCreateClass() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ClassInput & { created_by: string }) => {
      const { data, error } = await supabase
        .from("classes")
        .insert({ ...input, position: input.position ?? 0, source: "manual" })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: classesKeys.section(data.section_id) });
      queryClient.invalidateQueries({ queryKey: classesKeys.overview });
    },
  });
}

/**
 * Admin-only (classes_update). Works on synced rows too — re-filing a video
 * the sync left unsorted is the main way a channel upload reaches its
 * section, and the sync won't undo it: it only ever sets a section on rows
 * it is inserting for the first time, or on ones found in a mapped
 * playlist.
 */
export function useUpdateClass() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...changes }: { id: string } & Partial<ClassInput>) => {
      const { data, error } = await supabase
        .from("classes")
        .update({ ...changes, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      // The row may have moved between sections, so both lists are stale;
      // invalidating the "classes" prefix covers every section page at once.
      queryClient.invalidateQueries({ queryKey: classesKeys.all });
      queryClient.invalidateQueries({ queryKey: classesKeys.detail(data.id) });
      queryClient.invalidateQueries({ queryKey: classesKeys.overview });
    },
  });
}

/**
 * Admin-only (classes_delete is `is_admin()`).
 *
 * A manually added class is really deleted. A synced one can't be — the
 * video is still on the channel, so the next sync would insert it straight
 * back — so it's marked hidden instead, which every listing filters out and
 * the sync treats as "already seen". Either way the caller just says
 * "delete this" and the row stops appearing.
 */
export function useDeleteClass() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (target: SchoolClass | string) => {
      // Accepting a bare id keeps simple call sites working; only a full
      // row tells us whether hiding or deleting is the right move, so an id
      // alone is looked up first.
      const item = typeof target === "string" ? await fetchClassById(target) : target;

      if (item.source === "youtube") {
        const { error } = await supabase
          .from("classes")
          .update({ hidden: true, updated_at: new Date().toISOString() })
          .eq("id", item.id);
        if (error) throw error;
        return item.id;
      }

      const { error } = await supabase.from("classes").delete().eq("id", item.id);
      if (error) throw error;
      return item.id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: classesKeys.all });
      queryClient.invalidateQueries({ queryKey: classesKeys.overview });
    },
  });
}
