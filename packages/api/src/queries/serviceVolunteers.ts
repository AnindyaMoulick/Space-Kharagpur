import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import { servicesKeys } from "./services";
import type { ServiceVolunteer, VolunteerStatus } from "../types";

export const serviceVolunteersKeys = {
  byService: (serviceId: string) => ["service_volunteers", "service", serviceId] as const,
  mine: (serviceId: string, devoteeId: string) => ["service_volunteers", "mine", serviceId, devoteeId] as const,
  pending: ["service_volunteers", "pending"] as const,
  confirmedCount: (serviceId: string) => ["service_volunteers", "confirmed_count", serviceId] as const,
};

export async function fetchServiceVolunteers(serviceId: string): Promise<ServiceVolunteer[]> {
  const { data, error } = await supabase
    .from("service_volunteers")
    .select("*")
    .eq("service_id", serviceId);
  if (error) throw error;
  return data;
}

export function useServiceVolunteers(serviceId: string | undefined) {
  return useQuery({
    queryKey: serviceVolunteersKeys.byService(serviceId ?? ""),
    queryFn: () => fetchServiceVolunteers(serviceId as string),
    enabled: Boolean(serviceId),
  });
}

export async function fetchMyVolunteerRow(
  serviceId: string,
  devoteeId: string,
): Promise<ServiceVolunteer | null> {
  const { data, error } = await supabase
    .from("service_volunteers")
    .select("*")
    .eq("service_id", serviceId)
    .eq("devotee_id", devoteeId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export function useMyVolunteerRow(serviceId: string | undefined, devoteeId: string | undefined) {
  return useQuery({
    queryKey: serviceVolunteersKeys.mine(serviceId ?? "", devoteeId ?? ""),
    queryFn: () => fetchMyVolunteerRow(serviceId as string, devoteeId as string),
    enabled: Boolean(serviceId) && Boolean(devoteeId),
  });
}

/**
 * Confirmed-volunteer count for a service, via the service_confirmed_count()
 * RPC rather than a plain table count — service_volunteers_select only lets
 * a non-admin devotee see their own rows, so a client-side count can never
 * see other devotees' confirmed rows. Used to tell a devotee upfront (before
 * they apply) that a seva is already full.
 */
export async function fetchServiceConfirmedCount(serviceId: string): Promise<number> {
  const { data, error } = await supabase.rpc("service_confirmed_count", { p_service_id: serviceId });
  if (error) throw error;
  return data;
}

export function useServiceConfirmedCount(serviceId: string | undefined) {
  return useQuery({
    queryKey: serviceVolunteersKeys.confirmedCount(serviceId ?? ""),
    queryFn: () => fetchServiceConfirmedCount(serviceId as string),
    enabled: Boolean(serviceId),
  });
}

/**
 * Apply-state-machine: open+under capacity -> confirmed; open+at capacity ->
 * pending; closed is blocked server-side. This calls the apply_to_service()
 * RPC rather than doing a client-side count-then-insert: the capacity count
 * has to run with elevated privilege, because service_volunteers_select
 * only lets a devotee see their own rows — a plain client-side count of
 * "confirmed" rows can never see *other* devotees' rows and would always
 * read as 0, silently letting every applicant in as "confirmed" no matter
 * how full the seva already is. The RPC also locks the services row for the
 * duration, which closes the count-then-insert race at the capacity
 * boundary as a side effect.
 */
export function useApplyToService() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ serviceId }: { serviceId: string; devoteeId: string }) => {
      const { data, error } = await supabase.rpc("apply_to_service", { p_service_id: serviceId });
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: serviceVolunteersKeys.byService(data.service_id) });
      queryClient.invalidateQueries({
        queryKey: serviceVolunteersKeys.mine(data.service_id, data.devotee_id),
      });
      queryClient.invalidateQueries({ queryKey: serviceVolunteersKeys.confirmedCount(data.service_id) });
      queryClient.invalidateQueries({ queryKey: servicesKeys.detail(data.service_id) });
    },
  });
}

export async function fetchPendingVolunteers(): Promise<ServiceVolunteer[]> {
  const { data, error } = await supabase
    .from("service_volunteers")
    .select("*")
    .eq("status", "pending")
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

export function usePendingVolunteers() {
  return useQuery({ queryKey: serviceVolunteersKeys.pending, queryFn: fetchPendingVolunteers });
}

/**
 * A devotee marking their own assignment done — stops further deadline
 * reminders. Goes through the `mark_service_volunteer_completed` RPC rather
 * than a direct table update: the update RLS policy on service_volunteers
 * is admin-only (self-updating the row directly would also let a devotee
 * flip their own `status`), so this narrow security-definer function is the
 * one sanctioned way for a devotee to touch their own row.
 */
export function useMarkVolunteerCompleted() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc("mark_service_volunteer_completed", {
        volunteer_id: id,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: serviceVolunteersKeys.byService(data.service_id) });
      queryClient.invalidateQueries({
        queryKey: serviceVolunteersKeys.mine(data.service_id, data.devotee_id),
      });
    },
  });
}

/** Admin-only: set any service_volunteers row to any status, always. */
export function useUpdateVolunteerStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: VolunteerStatus }) => {
      const { data, error } = await supabase
        .from("service_volunteers")
        .update({ status })
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: serviceVolunteersKeys.byService(data.service_id) });
      queryClient.invalidateQueries({
        queryKey: serviceVolunteersKeys.mine(data.service_id, data.devotee_id),
      });
      queryClient.invalidateQueries({ queryKey: serviceVolunteersKeys.pending });
      queryClient.invalidateQueries({ queryKey: serviceVolunteersKeys.confirmedCount(data.service_id) });
    },
  });
}
