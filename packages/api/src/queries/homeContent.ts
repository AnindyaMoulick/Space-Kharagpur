import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import type { Announcement, HomeEvent } from "../types";

/**
 * Home screen Announcements and Events — admin-managed. Reads are open to
 * every signed-in devotee; writes are refused by RLS for non-admins (see
 * supabase/migrations/2026-12-14-home-announcements-and-events.sql), so the
 * app hiding the buttons is a convenience, not the protection.
 */

const BUCKET = "home-media";

export const homeContentKeys = {
  announcements: ["announcements"] as const,
  homeEvents: ["home-events"] as const,
};

/** Today in Asia/Kolkata as YYYY-MM-DD (IST is UTC+05:30, no DST). */
export function istToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10);
}

/** An image ready to upload: already compressed (WebP) by the caller. */
export type UploadImage = { data: ArrayBuffer; contentType: string; extension: string };

async function uploadImage(folder: string, image: UploadImage): Promise<{ path: string; url: string }> {
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${image.extension}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, image.data, {
    contentType: image.contentType,
    // A fresh name per upload, so the CDN can cache it forever.
    cacheControl: "31536000",
  });
  if (error) throw error;
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return { path, url: data.publicUrl };
}

/** Best effort: a leftover file is harmless, a failed save is not. */
async function removeImage(path: string | null | undefined) {
  if (!path) return;
  await supabase.storage.from(BUCKET).remove([path]).catch(() => undefined);
}

// ---------------------------------------------------------------------------
// Announcements
// ---------------------------------------------------------------------------

/** Every announcement, newest first. Split into current/past with splitAnnouncements. */
export function useAnnouncements() {
  return useQuery({
    queryKey: homeContentKeys.announcements,
    queryFn: async (): Promise<Announcement[]> => {
      const { data, error } = await supabase
        .from("announcements")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    staleTime: 60 * 1000,
  });
}

/** Current = no end date, or the end date is today or later (IST). */
export function splitAnnouncements(all: readonly Announcement[], today = istToday()) {
  const current: Announcement[] = [];
  const past: Announcement[] = [];
  for (const a of all) (a.show_until && a.show_until < today ? past : current).push(a);
  return { current, past };
}

export type SaveAnnouncementInput = {
  /** Present when editing. */
  existing?: Announcement;
  /** New image to upload; omit to keep the existing one (or have none). */
  image?: UploadImage;
  /** True to drop the existing image without replacing it. */
  removeImage?: boolean;
  title: string | null;
  text: string | null;
  /** "#RRGGBB" or null for the theme colour. */
  cardColor?: string | null;
  showUntil: string | null;
};

export function useSaveAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      existing,
      image,
      removeImage: dropImage,
      title,
      text,
      cardColor = null,
      showUntil,
    }: SaveAnnouncementInput) => {
      let imageFields: Pick<Announcement, "image_url" | "image_path"> | null = null;
      if (image) {
        const uploaded = await uploadImage("announcements", image);
        imageFields = { image_url: uploaded.url, image_path: uploaded.path };
      } else if (dropImage) {
        imageFields = { image_url: null, image_path: null };
      }
      const fields = {
        title,
        text,
        show_until: showUntil,
        // Only sent when there is a colour to store (or one to clear), so
        // posting keeps working on a database without the card_color column.
        ...(cardColor || existing?.card_color ? { card_color: cardColor } : {}),
      };
      if (existing) {
        const { data, error } = await supabase
          .from("announcements")
          .update({ ...fields, ...(imageFields ?? {}) })
          .eq("id", existing.id)
          .select()
          .single();
        if (error) {
          if (imageFields) await removeImage(imageFields.image_path);
          throw error;
        }
        if (imageFields) await removeImage(existing.image_path);
        return data;
      }
      const { data, error } = await supabase
        .from("announcements")
        .insert({ ...fields, ...(imageFields ?? {}) })
        .select()
        .single();
      if (error) {
        if (imageFields) await removeImage(imageFields.image_path);
        throw error;
      }
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: homeContentKeys.announcements }),
  });
}

export function useDeleteAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (announcement: Announcement) => {
      const { error } = await supabase.from("announcements").delete().eq("id", announcement.id);
      if (error) throw error;
      await removeImage(announcement.image_path);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: homeContentKeys.announcements }),
  });
}

// ---------------------------------------------------------------------------
// Home events
// ---------------------------------------------------------------------------

/** Every home event, by date ascending. Split with splitHomeEvents. */
export function useHomeEvents() {
  return useQuery({
    queryKey: homeContentKeys.homeEvents,
    queryFn: async (): Promise<HomeEvent[]> => {
      const { data, error } = await supabase
        .from("home_events")
        .select("*")
        .order("event_date", { ascending: true })
        .order("event_time", { ascending: true, nullsFirst: true });
      if (error) throw error;
      return data;
    },
    staleTime: 60 * 1000,
  });
}

/** Upcoming (today or later, soonest first) and past (most recent first). */
export function splitHomeEvents(all: readonly HomeEvent[], today = istToday()) {
  const upcoming = all.filter((e) => e.event_date >= today);
  const past = all.filter((e) => e.event_date < today).reverse();
  return { upcoming, past };
}

export type SaveHomeEventInput = {
  existing?: HomeEvent;
  /** New image to upload. */
  image?: UploadImage;
  /** True to drop the existing image without replacing it. */
  removeImage?: boolean;
  title: string;
  eventDate: string;
  eventTime: string | null;
  shortDescription: string;
  fullDescription: string;
};

export function useSaveHomeEvent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SaveHomeEventInput) => {
      const { existing } = input;
      let imageFields: Pick<HomeEvent, "image_url" | "image_path"> | undefined;
      if (input.image) {
        const uploaded = await uploadImage("events", input.image);
        imageFields = { image_url: uploaded.url, image_path: uploaded.path };
      } else if (input.removeImage) {
        imageFields = { image_url: null, image_path: null };
      }
      const fields = {
        title: input.title,
        event_date: input.eventDate,
        event_time: input.eventTime,
        short_description: input.shortDescription,
        full_description: input.fullDescription,
        ...(imageFields ?? {}),
      };
      const query = existing
        ? supabase.from("home_events").update(fields).eq("id", existing.id).select().single()
        : supabase.from("home_events").insert(fields).select().single();
      const { data, error } = await query;
      if (error) {
        if (input.image && imageFields) await removeImage(imageFields.image_path);
        throw error;
      }
      if (existing && imageFields) await removeImage(existing.image_path);
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: homeContentKeys.homeEvents }),
  });
}

export function useDeleteHomeEvent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (event: HomeEvent) => {
      const { error } = await supabase.from("home_events").delete().eq("id", event.id);
      if (error) throw error;
      await removeImage(event.image_path);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: homeContentKeys.homeEvents }),
  });
}
