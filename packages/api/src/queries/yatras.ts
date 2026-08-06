import { useQuery } from "@tanstack/react-query";
import { supabase } from "../client";
import type { Yatra } from "../types";

export const yatrasKeys = {
  all: ["yatras"] as const,
};

export async function fetchYatras(): Promise<Yatra[]> {
  const { data, error } = await supabase
    .from("yatras")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export function useYatras() {
  return useQuery({ queryKey: yatrasKeys.all, queryFn: fetchYatras });
}
