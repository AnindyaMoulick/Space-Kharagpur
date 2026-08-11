import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../client";
import { useSession } from "./auth";
import type { Devotee, DevoteeGender, DirectoryDevotee } from "../types";

export const devoteesKeys = {
  detail: (id: string) => ["devotees", id] as const,
  all: ["devotees"] as const,
  withContacts: ["devotees", "with_contacts"] as const,
  me: ["devotees", "me"] as const,
};

/**
 * Anything about a devotee *other than yourself* comes from the
 * `devotee_directory` view, never the `devotees` table: email, mobile, age
 * and appsheet_id are withheld from a normal session at the column-grant
 * level, so `select("*")` on the table is a hard permission error now, not
 * a wider result. See supabase/migrations/
 * 2026-08-09-restrict-devotee-directory-pii.sql.
 */
export async function fetchDevoteeById(id: string): Promise<DirectoryDevotee> {
  const { data, error } = await supabase.from("devotee_directory").select("*").eq("id", id).single();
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

export async function fetchDevotees(): Promise<DirectoryDevotee[]> {
  const { data, error } = await supabase
    .from("devotee_directory")
    .select("*")
    .order("name", { ascending: true });
  if (error) throw error;
  return data;
}

/** Directory of every registered devotee — for the Devotees tab. */
export function useDevotees() {
  return useQuery({ queryKey: devoteesKeys.all, queryFn: fetchDevotees });
}

/**
 * The same directory with contact details, for admins. Goes through the
 * `admin_devotee_directory()` RPC, which checks is_admin() server-side —
 * the previous version of this screen fetched every column for everyone and
 * left the hiding to a render-time `if (isAdmin)`, which is no protection
 * at all. Throws "Admins only." for anyone else, so only call it when the
 * caller is an admin.
 */
export async function fetchDevoteesWithContacts(): Promise<Devotee[]> {
  const { data, error } = await supabase.rpc("admin_devotee_directory");
  if (error) throw error;
  return data ?? [];
}

export function useDevoteesWithContacts(enabled: boolean) {
  return useQuery({
    queryKey: devoteesKeys.withContacts,
    queryFn: fetchDevoteesWithContacts,
    enabled,
  });
}

/**
 * The caller's own row, in full. `my_devotee_profile()` is security definer
 * and hard-filtered to auth.uid(), which is what makes own-row email/mobile/
 * age reachable at all now that the table's column grant withholds them.
 * Returns null when the signed-in user has no devotees row yet.
 */
export async function fetchMyProfile(): Promise<Devotee | null> {
  const { data, error } = await supabase.rpc("my_devotee_profile");
  if (error) throw error;
  return data?.[0] ?? null;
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
  const existing = await fetchMyProfile();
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

  // No `.select()` on the insert: returning the row would mean reading
  // email back off the table, which a normal session no longer has the
  // column privilege for. The row is read back through
  // my_devotee_profile() below instead.
  let { error: insertError } = await supabase.from("devotees").insert(payload);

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
      ({ error: insertError } = await supabase.from("devotees").insert(payload));
    }
  }

  if (insertError) throw insertError;

  const created = await fetchMyProfile();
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

  // Keyed separately from devoteesKeys.detail(id): that key holds the
  // directory shape (no email/mobile/age), and the two would clobber each
  // other in the cache the moment any screen looked *you* up by id.
  const query = useQuery({
    queryKey: devoteesKeys.me,
    queryFn: () => fetchOrCreateDevotee(session as Session),
    enabled: Boolean(userId),
  });

  const devotee = query.data ?? null;

  return {
    session,
    devotee,
    isAdmin: devotee?.is_admin ?? false,
    isLoading: isSessionLoading || (Boolean(userId) && query.isLoading),
  };
}

/**
 * Profile-edit writes: name/gender/age/avatar on the caller's own row.
 * Email is deliberately not editable here — changing it is really "a
 * different login" (a new auth identity), not a profile field.
 */
export function useUpdateDevotee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      input: { id: string } & Partial<Pick<Devotee, "name" | "gender" | "age" | "avatar_url">>,
    ) => {
      const { id, ...changes } = input;
      // Reads back the directory columns only — `select()` would expand to
      // `*`, and email/mobile/age are no longer readable off the table.
      const { data, error } = await supabase
        .from("devotees")
        .update(changes)
        .eq("id", id)
        .select("id, name, gender, avatar_url, is_admin, created_at")
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: devoteesKeys.detail(data.id) });
      queryClient.invalidateQueries({ queryKey: devoteesKeys.all });
      queryClient.invalidateQueries({ queryKey: devoteesKeys.withContacts });
      queryClient.invalidateQueries({ queryKey: devoteesKeys.me });
    },
  });
}

/**
 * Uploads an avatar image to the `avatars` storage bucket at
 * "{devoteeId}/avatar.jpg" (fixed filename — always overwrites the
 * previous one) and returns its public URL. Caller still needs to save
 * that URL onto the devotees row via useUpdateDevotee.
 */
export async function uploadAvatar(devoteeId: string, file: Blob, contentType: string): Promise<string> {
  const path = `${devoteeId}/avatar.jpg`;
  const { error: uploadError } = await supabase.storage
    .from("avatars")
    .upload(path, file, { upsert: true, contentType });
  if (uploadError) throw uploadError;

  const { data } = supabase.storage.from("avatars").getPublicUrl(path);
  // Bust any CDN/browser cache for the fixed filename so the new image
  // actually shows up immediately instead of a stale cached one.
  return `${data.publicUrl}?t=${Date.now()}`;
}
