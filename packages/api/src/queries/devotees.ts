import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../client";
import { useSession } from "./auth";
import type { Devotee, DevoteeGender } from "../types";

export const devoteesKeys = {
  detail: (id: string) => ["devotees", id] as const,
  all: ["devotees"] as const,
};

export async function fetchDevoteeById(id: string): Promise<Devotee> {
  const { data, error } = await supabase.from("devotees").select("*").eq("id", id).single();
  if (error) throw error;
  return data;
}

export function useDevotee(id: string | undefined) {
  return useQuery({
    queryKey: devoteesKeys.detail(id ?? ""),
    queryFn: () => fetchDevoteeById(id as string),
    enabled: Boolean(id),
  });
}

export async function fetchDevotees(): Promise<Devotee[]> {
  const { data, error } = await supabase.from("devotees").select("*").order("name", { ascending: true });
  if (error) throw error;
  return data;
}

/** Directory of every registered devotee — for the Devotees tab. */
export function useDevotees() {
  return useQuery({ queryKey: devoteesKeys.all, queryFn: fetchDevotees });
}

/**
 * The stored name, defensively scrubbed of anything that looks like an
 * email: some legacy rows (created before the signup form required a real
 * name) have their email address sitting in the `name` column. Refuses to
 * ever surface one via the *name*, regardless of what garbage is in the
 * underlying data — the devotee's real email (from `Devotee.email`) is a
 * separate field.
 *
 * No honorific here (unlike formatDevoteeDisplayName) — use this wherever
 * gender shouldn't be inferred from the name, e.g. the devotee directory's
 * non-admin view, which is meant to show only name and photo.
 */
export function safeDevoteeName(devotee: Pick<Devotee, "name">): string {
  return devotee.name.includes("@") ? (devotee.name.split("@")[0] ?? devotee.name) : devotee.name;
}

/**
 * "FirstName Prabhu" / "FirstName Mataji" — the traditional address form
 * used everywhere a devotee's name is shown. Falls back to the full stored
 * name if gender hasn't been set yet.
 */
export function formatDevoteeDisplayName(devotee: Pick<Devotee, "name" | "gender">): string {
  const safeName = safeDevoteeName(devotee);
  const firstName = safeName.trim().split(/\s+/)[0] || safeName;
  if (devotee.gender === "male") return `${firstName} Prabhu`;
  if (devotee.gender === "female") return `${firstName} Mataji`;
  return safeName;
}

/**
 * A signed-in `auth.users` row has no matching `devotees` row until one is
 * created — there's no DB trigger for this (RLS's `devotees_insert` policy
 * allows `id = auth.uid()` specifically so the client can self-provision on
 * first login). Fetch-or-create so a brand-new sign-in doesn't get stuck on
 * a missing row. name/gender come from auth user_metadata, which the
 * signup form sets directly (see signUpWithEmail) — there's no separate
 * onboarding step. Google sign-in only provides a name, not gender; that's
 * an accepted gap until Google OAuth is wired up for real.
 */
async function fetchOrCreateDevotee(session: Session): Promise<Devotee> {
  const { data: existing, error: fetchError } = await supabase
    .from("devotees")
    .select("*")
    .eq("id", session.user.id)
    .maybeSingle();
  if (fetchError) throw fetchError;
  if (existing) return existing;

  const payload: Partial<Devotee> & { id: string; name: string; email: string } = {
    id: session.user.id,
    name:
      (session.user.user_metadata?.full_name as string | undefined) ??
      (session.user.user_metadata?.name as string | undefined) ??
      "",
    email: session.user.email ?? "",
    gender: (session.user.user_metadata?.gender as DevoteeGender | undefined) ?? null,
  };

  let { data: created, error: insertError } = await supabase
    .from("devotees")
    .insert(payload)
    .select()
    .single();

  // Schema-drift guard: supabase/schema.sql is the source of truth, but the
  // deployed project can lag behind it — migrations have historically been
  // applied piecemeal by hand rather than by running schema.sql directly
  // (see docs/follow-up.md). If PostgREST rejects a column that schema.sql
  // says should exist (PGRST204 — "column not found in schema cache"),
  // drop just that field and retry once rather than hard-blocking every
  // sign-up until the live DB is patched to match.
  if (insertError?.code === "PGRST204") {
    const missingColumn = /Could not find the '(.+?)' column/.exec(insertError.message)?.[1] as
      | keyof typeof payload
      | undefined;
    if (missingColumn && missingColumn in payload) {
      delete payload[missingColumn];
      ({ data: created, error: insertError } = await supabase
        .from("devotees")
        .insert(payload)
        .select()
        .single());
    }
  }

  if (insertError) throw insertError;
  if (!created) throw new Error("Insert into devotees returned no row");
  return created;
}

/**
 * Combines the current auth session with the matching devotees row, giving
 * screens a single `isAdmin` flag to gate admin-only UI (the "Approvals" tab,
 * notification compose, etc).
 */
export function useProfile() {
  const { session, isLoading: isSessionLoading } = useSession();
  const userId = session?.user.id;

  const query = useQuery({
    queryKey: devoteesKeys.detail(userId ?? ""),
    queryFn: () => fetchOrCreateDevotee(session as Session),
    enabled: Boolean(userId),
  });

  const devotee = query.data ?? null;

  return {
    session,
    devotee,
    isAdmin: (devotee?.is_admin ?? false) && !devotee?.removed_at,
    /** An admin removed this devotee: the app shows a notice and signs them out. */
    isRemoved: Boolean(devotee?.removed_at),
    isLoading: isSessionLoading || (Boolean(userId) && query.isLoading),
  };
}

/**
 * Profile-edit writes: name/mobile/gender/date of birth/spiritual guide/avatar
 * on the caller's own row.
 * Email is deliberately not editable here — changing it is really "a
 * different login" (a new auth identity), not a profile field.
 */
export function useUpdateDevotee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      input: { id: string } & Partial<
        Pick<Devotee, "name" | "mobile" | "gender" | "date_of_birth" | "spiritual_guide" | "avatar_url" | "theme">
      >,
    ) => {
      const { id, ...changes } = input;
      const { data, error } = await supabase
        .from("devotees")
        .update(changes)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: devoteesKeys.detail(data.id) });
      queryClient.invalidateQueries({ queryKey: devoteesKeys.all });
    },
  });
}

/**
 * Uploads an avatar image to the `avatars` storage bucket at
 * "{devoteeId}/avatar.webp" (or ".jpg" for legacy callers — fixed filename
 * always overwrites the previous one) and returns its public URL. Caller still
 * needs to save that URL onto the devotees row via useUpdateDevotee.
 */
export async function uploadAvatar(
  devoteeId: string,
  file: Blob | ArrayBuffer,
  contentType: string,
): Promise<string> {
  const isWebp = contentType === "image/webp";
  const path = `${devoteeId}/avatar.${isWebp ? "webp" : "jpg"}`;
  const { error: uploadError } = await supabase.storage
    .from("avatars")
    .upload(path, file, { upsert: true, contentType, cacheControl: "31536000" });
  if (uploadError) throw uploadError;

  // Clean up any legacy avatar.jpg when upgrading a devotee to WebP so old
  // larger files don't linger in Storage.
  if (isWebp) {
    await supabase.storage.from("avatars").remove([`${devoteeId}/avatar.jpg`]).catch(() => undefined);
  }

  const { data } = supabase.storage.from("avatars").getPublicUrl(path);
  // Bust any CDN/browser cache for the fixed filename so the new image
  // actually shows up immediately instead of a stale cached one.
  return `${data.publicUrl}?t=${Date.now()}`;
}
