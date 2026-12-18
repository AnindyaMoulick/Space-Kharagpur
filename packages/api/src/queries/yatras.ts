import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import type {
  FamilyLink,
  PaymentMode,
  RoomAssignment,
  TicketPassenger,
  TrainTicket,
  Yatra,
  YatraRegistration,
  YatraRoom,
} from "../types";

// Yatra: registration, family, rooms and train tickets
// (supabase/migrations/2026-12-25-yatra-registration.sql).
//
// Every key starts with "yatras", so a live change to any yatra table
// (liveUpdates.ts) refreshes all of them.

export const yatrasKeys = {
  all: ["yatras"] as const,
  list: ["yatras", "list"] as const,
  counts: ["yatras", "counts"] as const,
  family: (userId: string) => ["yatras", "family", userId] as const,
  registrations: (yatraId: string) => ["yatras", "registrations", yatraId] as const,
  mine: (userId: string) => ["yatras", "mine", userId] as const,
  logistics: (yatraId: string) => ["yatras", "logistics", yatraId] as const,
};

// ---------------------------------------------------------------------------
// Yatras
// ---------------------------------------------------------------------------

export async function fetchYatras(): Promise<Yatra[]> {
  const { data, error } = await supabase
    .from("yatras")
    .select("*")
    .order("start_date", { ascending: false, nullsFirst: true })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export function useYatras() {
  return useQuery({ queryKey: yatrasKeys.list, queryFn: fetchYatras });
}

/** People registered per yatra. A database function, so devotees see totals without seeing who. */
export function useYatraCounts() {
  return useQuery({
    queryKey: yatrasKeys.counts,
    queryFn: async (): Promise<Record<string, number>> => {
      const { data, error } = await supabase.rpc("yatra_registration_counts");
      if (error) throw error;
      const counts: Record<string, number> = {};
      for (const row of data ?? []) counts[row.yatra_id] = Number(row.registered);
      return counts;
    },
  });
}

export type YatraInput = Pick<
  Yatra,
  "name" | "place" | "start_date" | "end_date" | "fee_per_person" | "status" | "notes"
> & { id?: string };

export function useSaveYatra() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...fields }: YatraInput): Promise<Yatra> => {
      if (id) {
        const { data, error } = await supabase.from("yatras").update(fields).eq("id", id).select().single();
        if (error) throw error;
        return data;
      }
      const { data: auth } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from("yatras")
        .insert({ ...fields, created_by: auth.user?.id ?? null })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: yatrasKeys.all }),
  });
}

export function useDeleteYatra() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("yatras").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: yatrasKeys.all }),
  });
}

// ---------------------------------------------------------------------------
// Family
// ---------------------------------------------------------------------------

export function useFamilyLinks(userId: string | undefined) {
  return useQuery({
    queryKey: yatrasKeys.family(userId ?? ""),
    queryFn: async (): Promise<FamilyLink[]> => {
      const { data, error } = await supabase
        .from("family_links")
        .select("*")
        .eq("user_id", userId as string)
        .order("created_at");
      if (error) throw error;
      return data;
    },
    enabled: Boolean(userId),
  });
}

export type FamilyLinkInput = Pick<
  FamilyLink,
  "user_id" | "member_devotee_id" | "name" | "gender" | "date_of_birth" | "relation"
> & { id?: string; aadhaar_number?: string | null };

export function useSaveFamilyLink() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...fields }: FamilyLinkInput) => {
      const query = id
        ? supabase.from("family_links").update(fields).eq("id", id)
        : supabase.from("family_links").insert(fields);
      const { error } = await query;
      if (error) {
        if (error.code === "23505") throw new Error("This devotee is already in your family.");
        throw error;
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: yatrasKeys.all }),
  });
}

export function useDeleteFamilyLink() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("family_links").delete().eq("id", id);
      if (error) {
        if (error.code === "23503") {
          throw new Error("They are registered for a yatra. Cancel that registration first.");
        }
        throw error;
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: yatrasKeys.all }),
  });
}

// ---------------------------------------------------------------------------
// Registrations
// ---------------------------------------------------------------------------

export type RegistrationsData = {
  registrations: YatraRegistration[];
  /** Basic family members those registrations point at, by id. */
  familyLinks: Record<string, FamilyLink>;
};

async function withFamilyLinks(registrations: YatraRegistration[]): Promise<RegistrationsData> {
  const ids = [...new Set(registrations.map((r) => r.family_link_id).filter((id): id is string => Boolean(id)))];
  const familyLinks: Record<string, FamilyLink> = {};
  if (ids.length) {
    const { data, error } = await supabase.from("family_links").select("*").in("id", ids);
    if (error) throw error;
    for (const link of data) familyLinks[link.id] = link;
  }
  return { registrations, familyLinks };
}

/** Everyone registered for one yatra (all of them for Yatra admins; your own family otherwise). */
export function useYatraRegistrations(yatraId: string | undefined) {
  return useQuery({
    queryKey: yatrasKeys.registrations(yatraId ?? ""),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("yatra_registrations")
        .select("*")
        .eq("yatra_id", yatraId as string)
        .order("created_at");
      if (error) throw error;
      return withFamilyLinks(data);
    },
    enabled: Boolean(yatraId),
  });
}

/** Registrations for you and the family you registered, across every yatra. */
export function useMyRegistrations(userId: string | undefined) {
  return useQuery({
    queryKey: yatrasKeys.mine(userId ?? ""),
    queryFn: async () => {
      const id = userId as string;
      const { data, error } = await supabase
        .from("yatra_registrations")
        .select("*")
        .or(`devotee_id.eq.${id},family_head_id.eq.${id},registered_by.eq.${id}`)
        .order("created_at");
      if (error) throw error;
      return withFamilyLinks(data);
    },
    enabled: Boolean(userId),
  });
}

export type NewRegistration = {
  devotee_id: string | null;
  family_link_id: string | null;
};

export function useRegisterForYatra() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      yatraId: string;
      familyHeadId: string;
      amountDue: number;
      people: NewRegistration[];
    }) => {
      const { data: auth } = await supabase.auth.getUser();
      const rows = input.people.map((p) => ({
        yatra_id: input.yatraId,
        devotee_id: p.devotee_id,
        family_link_id: p.family_link_id,
        family_head_id: input.familyHeadId,
        registered_by: auth.user?.id ?? null,
        amount_due: input.amountDue,
      }));
      const { error } = await supabase.from("yatra_registrations").insert(rows);
      if (error) {
        if (error.code === "23505") throw new Error("One of them is already registered for this yatra.");
        throw error;
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: yatrasKeys.all }),
  });
}

export function useUpdatePayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id: string;
      amount_due: number;
      amount_paid: number;
      payment_mode: PaymentMode | null;
    }) => {
      const { id, ...fields } = input;
      const { error } = await supabase.from("yatra_registrations").update(fields).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: yatrasKeys.all }),
  });
}

export function useCancelRegistration() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from("yatra_registrations").delete().eq("id", id).select("id");
      if (error) throw error;
      if (!data.length) throw new Error("This registration can no longer be cancelled here. Ask a yatra organiser.");
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: yatrasKeys.all }),
  });
}

// ---------------------------------------------------------------------------
// Rooms and train tickets
// ---------------------------------------------------------------------------

export type YatraLogistics = {
  rooms: YatraRoom[];
  assignments: RoomAssignment[];
  tickets: TrainTicket[];
  passengers: TicketPassenger[];
};

/** Rooms, room assignments, tickets and seats of one yatra (as far as the caller may see them). */
export function useYatraLogistics(yatraId: string | undefined) {
  return useQuery({
    queryKey: yatrasKeys.logistics(yatraId ?? ""),
    queryFn: async (): Promise<YatraLogistics> => {
      const id = yatraId as string;
      const [rooms, tickets] = await Promise.all([
        supabase.from("yatra_rooms").select("*").eq("yatra_id", id).order("room_name"),
        supabase.from("train_tickets").select("*").eq("yatra_id", id).order("travel_date").order("created_at"),
      ]);
      if (rooms.error) throw rooms.error;
      if (tickets.error) throw tickets.error;
      const roomIds = rooms.data.map((r) => r.id);
      const ticketIds = tickets.data.map((t) => t.id);
      const [assignments, passengers] = await Promise.all([
        roomIds.length
          ? supabase.from("room_assignments").select("*").in("room_id", roomIds)
          : Promise.resolve({ data: [] as RoomAssignment[], error: null }),
        ticketIds.length
          ? supabase.from("ticket_passengers").select("*").in("ticket_id", ticketIds)
          : Promise.resolve({ data: [] as TicketPassenger[], error: null }),
      ]);
      if (assignments.error) throw assignments.error;
      if (passengers.error) throw passengers.error;
      return {
        rooms: rooms.data,
        tickets: tickets.data,
        assignments: assignments.data ?? [],
        passengers: passengers.data ?? [],
      };
    },
    enabled: Boolean(yatraId),
  });
}

export type RoomInput = Pick<YatraRoom, "yatra_id" | "room_name" | "place" | "capacity" | "type"> & { id?: string };

export function useSaveRoom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...fields }: RoomInput) => {
      const { error } = id
        ? await supabase.from("yatra_rooms").update(fields).eq("id", id)
        : await supabase.from("yatra_rooms").insert(fields);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: yatrasKeys.all }),
  });
}

export function useDeleteRoom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("yatra_rooms").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: yatrasKeys.all }),
  });
}

/** Puts registrations in a room (roomId null takes them out of any room). */
export function useAssignRoom() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ registrationIds, roomId }: { registrationIds: string[]; roomId: string | null }) => {
      if (!registrationIds.length) return;
      if (roomId === null) {
        const { error } = await supabase.from("room_assignments").delete().in("registration_id", registrationIds);
        if (error) throw error;
        return;
      }
      const { error } = await supabase
        .from("room_assignments")
        .upsert(
          registrationIds.map((registration_id) => ({ registration_id, room_id: roomId })),
          { onConflict: "registration_id" },
        );
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: yatrasKeys.all }),
  });
}

export type TicketInput = Pick<
  TrainTicket,
  "yatra_id" | "journey" | "train_name" | "train_number" | "travel_date" | "pnr" | "booked_by"
> & {
  id?: string;
  passengers: { registration_id: string; coach: string | null; seat: string | null }[];
};

/** Saves a ticket and makes its passenger list exactly `passengers`. */
export function useSaveTicket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, passengers, ...fields }: TicketInput) => {
      let ticketId = id;
      if (ticketId) {
        const { error } = await supabase.from("train_tickets").update(fields).eq("id", ticketId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("train_tickets").insert(fields).select("id").single();
        if (error) throw error;
        ticketId = data.id;
      }
      const keep = passengers.map((p) => p.registration_id);
      let remove = supabase.from("ticket_passengers").delete().eq("ticket_id", ticketId);
      if (keep.length) remove = remove.not("registration_id", "in", `(${keep.join(",")})`);
      const { error: removeError } = await remove;
      if (removeError) throw removeError;
      if (passengers.length) {
        const { error } = await supabase
          .from("ticket_passengers")
          .upsert(
            passengers.map((p) => ({ ...p, ticket_id: ticketId as string })),
            { onConflict: "ticket_id,registration_id" },
          );
        if (error) throw error;
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: yatrasKeys.all }),
  });
}

export function useDeleteTicket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("train_tickets").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: yatrasKeys.all }),
  });
}
