import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import type { Service } from "../types";

// Reference pattern for all other entities: query keys, a fetch-fn, a
// useQuery hook wrapping it, and mutation hooks that invalidate the
// relevant query key on success.

export const servicesKeys = {
  all: ["services"] as const,
  detail: (id: string) => ["services", id] as const,
};

export async function fetchServices(): Promise<Service[]> {
  const { data, error } = await supabase
    .from("services")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export function useServices() {
  return useQuery({ queryKey: servicesKeys.all, queryFn: fetchServices });
}

export async function fetchServiceById(serviceId: string): Promise<Service> {
  const { data, error } = await supabase
    .from("services")
    .select("*")
    .eq("id", serviceId)
    .single();
  if (error) throw error;
  return data;
}

export function useService(serviceId: string | undefined) {
  return useQuery({
    queryKey: servicesKeys.detail(serviceId ?? ""),
    queryFn: () => fetchServiceById(serviceId as string),
    enabled: Boolean(serviceId),
  });
}

export function useCreateService() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: Pick<Service, "title" | "description" | "type" | "capacity" | "deadline">) => {
      const { data, error } = await supabase.from("services").insert(input).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: servicesKeys.all });
    },
  });
}

export function useUpdateService() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...input }: Partial<Service> & { id: string }) => {
      const { data, error } = await supabase.from("services").update(input).eq("id", id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: servicesKeys.all });
      queryClient.invalidateQueries({ queryKey: servicesKeys.detail(data.id) });
    },
  });
}

export function useDeleteService() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("services").delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: servicesKeys.all });
    },
  });
}
