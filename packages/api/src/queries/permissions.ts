import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import { useSession } from "./auth";
import { devoteesKeys, useProfile } from "./devotees";
import type { DevoteePermission, PermissionDef, PermissionKey } from "../types";

// Feature-level permissions (supabase/migrations/2026-12-12-devotee-permissions.sql).
//
// The database enforces every permission in RLS; these hooks only decide
// what the app shows. useCan() is the one check screens use. Admins get
// every key from my_permissions(), so screens never special-case them.
// Managing devotees stays admin-only: gate that with useProfile().isAdmin.

export const permissionsKeys = {
  mine: (userId: string) => ["my-permissions", userId] as const,
  catalogue: ["permissions"] as const,
  allGrants: ["devotee-permissions"] as const,
};

/** The signed-in devotee's permission keys. Refetched on focus, so a grant shows up on next open. */
export function useMyPermissions() {
  const { session } = useSession();
  const userId = session?.user.id ?? "";
  return useQuery({
    queryKey: permissionsKeys.mine(userId),
    queryFn: async (): Promise<PermissionKey[]> => {
      const { data, error } = await supabase.rpc("my_permissions");
      if (error) throw error;
      return data ?? [];
    },
    enabled: Boolean(userId),
    staleTime: 30_000,
  });
}

/**
 * `can(key)` is true when the devotee holds `key` (admins hold all).
 * `canAny([...])` is true when they hold at least one. Both are false while
 * loading, so restricted UI never flashes in before the answer arrives.
 * An admin passes every check from their devotee row alone, so admins keep
 * working even where my_permissions() is missing (database not migrated yet).
 */
export function useCan() {
  const { isAdmin, isLoading: isProfileLoading } = useProfile();
  const { data, isLoading } = useMyPermissions();
  const held = new Set(data ?? []);
  return {
    can: (key: PermissionKey) => isAdmin || held.has(key),
    canAny: (keys: readonly PermissionKey[]) => isAdmin || keys.some((key) => held.has(key)),
    isLoading: isProfileLoading || (!isAdmin && isLoading),
  };
}

/** The list of grantable permissions, in display order. */
export function usePermissionCatalogue() {
  return useQuery({
    queryKey: permissionsKeys.catalogue,
    queryFn: async (): Promise<PermissionDef[]> => {
      const { data, error } = await supabase.from("permissions").select("*").order("sort_order");
      if (error) throw error;
      return data;
    },
    staleTime: Infinity,
  });
}

/** Every grant, for the admin's devotee list. Admin-only under RLS. */
export function useAllDevoteePermissions(enabled: boolean) {
  return useQuery({
    queryKey: permissionsKeys.allGrants,
    queryFn: async (): Promise<Record<string, PermissionKey[]>> => {
      const { data, error } = await supabase.from("devotee_permissions").select("devotee_id, permission");
      if (error) throw error;
      const byDevotee: Record<string, PermissionKey[]> = {};
      for (const row of data as Pick<DevoteePermission, "devotee_id" | "permission">[]) {
        (byDevotee[row.devotee_id] ??= []).push(row.permission);
      }
      return byDevotee;
    },
    enabled,
  });
}

/**
 * supabase-js returns errors as plain objects, not Error instances, so a
 * screen's `e instanceof Error` check would hide the real reason. Rethrow as
 * a proper Error carrying the database's message.
 */
function toError(error: { message?: string; details?: string | null; hint?: string | null }): Error {
  const parts = [error.message, error.details, error.hint].filter(Boolean);
  return new Error(parts.length > 0 ? parts.join(" — ") : "The database refused the change.");
}

/** PostgREST's "function not found": the database hasn't been migrated yet. */
const isMissingFunction = (error: { code?: string }) => error.code === "PGRST202";

function useInvalidateAccess() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: permissionsKeys.allGrants });
    queryClient.invalidateQueries({ queryKey: ["my-permissions"] });
    queryClient.invalidateQueries({ queryKey: devoteesKeys.all });
  };
}

/** Grant or revoke one permission. Saves immediately. */
export function useSetDevoteePermission() {
  const invalidate = useInvalidateAccess();
  return useMutation({
    mutationFn: async ({
      devoteeId,
      permission,
      granted,
    }: {
      devoteeId: string;
      permission: PermissionKey;
      granted: boolean;
    }) => {
      const { error } = await supabase.rpc("set_devotee_permission", {
        target: devoteeId,
        perm: permission,
        grant_it: granted,
      });
      if (!error) return;
      if (!isMissingFunction(error)) throw toError(error);

      // Older database without set_devotee_permission(): write the table directly.
      if (granted) {
        const { data: session } = await supabase.auth.getSession();
        const { error: writeError } = await supabase.from("devotee_permissions").upsert(
          { devotee_id: devoteeId, permission, granted_by: session.session?.user.id ?? null },
          { onConflict: "devotee_id,permission", ignoreDuplicates: true },
        );
        if (writeError) throw toError(writeError);
      } else {
        const { error: writeError } = await supabase
          .from("devotee_permissions")
          .delete()
          .eq("devotee_id", devoteeId)
          .eq("permission", permission);
        if (writeError) throw toError(writeError);
      }
    },
    onSuccess: invalidate,
  });
}

/** Make or unmake an admin. The database refuses an admin demoting themselves. */
export function useSetDevoteeAdmin() {
  const invalidate = useInvalidateAccess();
  return useMutation({
    mutationFn: async ({ devoteeId, isAdmin }: { devoteeId: string; isAdmin: boolean }) => {
      const { error } = await supabase.rpc("set_devotee_admin", { target: devoteeId, make_admin: isAdmin });
      if (!error) return;
      if (!isMissingFunction(error)) throw toError(error);

      // Older database without set_devotee_admin(): write the column directly.
      // .select() so a write that RLS silently skipped shows up as no rows.
      const { data, error: writeError } = await supabase
        .from("devotees")
        .update({ is_admin: isAdmin })
        .eq("id", devoteeId)
        .select("id");
      if (writeError) throw toError(writeError);
      if (!data || data.length === 0) {
        throw new Error("The change wasn't saved. Run the latest database migration and try again.");
      }
    },
    onSuccess: invalidate,
  });
}

/** Back to a standard devotee: all permissions and admin access removed. */
export function useResetDevoteeAccess() {
  const invalidate = useInvalidateAccess();
  return useMutation({
    mutationFn: async (devoteeId: string) => {
      const { error } = await supabase.rpc("reset_devotee_access", { target: devoteeId });
      if (error) throw toError(error);
    },
    onSuccess: invalidate,
  });
}

/** Soft remove: the devotee is signed out and shut out until restored. */
export function useRemoveDevotee() {
  const invalidate = useInvalidateAccess();
  return useMutation({
    mutationFn: async (devoteeId: string) => {
      const { error } = await supabase.rpc("remove_devotee", { target: devoteeId });
      if (error) throw toError(error);
    },
    onSuccess: invalidate,
  });
}

export function useRestoreDevotee() {
  const invalidate = useInvalidateAccess();
  return useMutation({
    mutationFn: async (devoteeId: string) => {
      const { error } = await supabase.rpc("restore_devotee", { target: devoteeId });
      if (error) throw toError(error);
    },
    onSuccess: invalidate,
  });
}
