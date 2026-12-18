import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import { normalizeAadhaarNumber, type DevoteeIdProof } from "../types";

export const idProofKeys = {
  all: ["devotee-id-proof"] as const,
  detail: (devoteeId: string) => ["devotee-id-proof", devoteeId] as const,
  batch: (idsKey: string) => ["devotee-id-proof", "batch", idsKey] as const,
};

/**
 * Fetches a devotee's private Aadhaar card number. RLS restricts this to the
 * devotee themselves, admins and Yatra organisers (`manage_yatras`).
 */
export function useDevoteeIdProof(devoteeId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: idProofKeys.detail(devoteeId ?? ""),
    queryFn: async (): Promise<DevoteeIdProof | null> => {
      const { data, error } = await supabase
        .from("devotee_id_proofs")
        .select("*")
        .eq("devotee_id", devoteeId as string)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: Boolean(devoteeId) && enabled,
  });
}

/**
 * Fetches Aadhaar card numbers for a set of devotees (for Yatra organisers in
 * Registration List and Reports). Returns a map of devotee_id -> 12-digit string.
 */
export function useDevoteeIdProofs(devoteeIds: string[], enabled = true) {
  const uniqueIds = [...new Set(devoteeIds.filter(Boolean))].sort();
  const idsKey = uniqueIds.join(",");

  return useQuery({
    queryKey: idProofKeys.batch(idsKey),
    queryFn: async (): Promise<Record<string, string | null>> => {
      if (!uniqueIds.length) return {};
      const { data, error } = await supabase
        .from("devotee_id_proofs")
        .select("devotee_id, aadhaar_number")
        .in("devotee_id", uniqueIds);
      if (error) throw error;
      const map: Record<string, string | null> = {};
      for (const row of data) map[row.devotee_id] = row.aadhaar_number;
      return map;
    },
    enabled: enabled && uniqueIds.length > 0,
  });
}

export type SaveDevoteeIdProofInput = {
  devoteeId: string;
  aadhaarNumber: string | null;
};

/**
 * Upserts (or clears) a devotee's private 12-digit Aadhaar card number.
 */
export function useSaveDevoteeIdProof() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ devoteeId, aadhaarNumber }: SaveDevoteeIdProofInput): Promise<DevoteeIdProof | null> => {
      const normalized = aadhaarNumber ? normalizeAadhaarNumber(aadhaarNumber) : "";

      if (!normalized) {
        const { error } = await supabase.from("devotee_id_proofs").delete().eq("devotee_id", devoteeId);
        if (error) throw error;
        return null;
      }

      const { data, error } = await supabase
        .from("devotee_id_proofs")
        .upsert(
          {
            devotee_id: devoteeId,
            aadhaar_number: normalized,
          },
          { onConflict: "devotee_id" },
        )
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data, variables) => {
      queryClient.setQueryData(idProofKeys.detail(variables.devoteeId), data);
      queryClient.invalidateQueries({ queryKey: idProofKeys.all });
    },
  });
}
