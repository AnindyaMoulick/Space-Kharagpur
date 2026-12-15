import { useQuery } from "@tanstack/react-query";
import { supabase } from "../client";

/**
 * Admin report of who took which seva. Reads the rows the selection flow
 * already writes (service_volunteers for Seva, daily_seva_bookings for
 * Daily Seva); RLS lets manage_seva read everyone's.
 */

export type SevaParticipant = {
  /** The selection row's id. */
  id: string;
  devoteeId: string;
  name: string;
  email: string | null;
  mobile: string | null;
  /** When the devotee was confirmed. */
  confirmedAt: string;
};

export type SevaReportItem = {
  id: string;
  kind: "seva" | "daily_seva";
  title: string;
  /** Daily Seva only: the day and times of the slot. */
  date: string | null;
  startTime: string | null;
  endTime: string | null;
  capacity: number | null;
  /** Daily Seva only: places booked outside the app. */
  offlineBooked: number;
  participants: SevaParticipant[];
};

type DevoteeRef = { id: string; name: string | null; email: string | null; mobile: string | null } | null;

function toParticipant(id: string, devotee: DevoteeRef, devoteeId: string, at: string): SevaParticipant {
  return {
    id,
    devoteeId,
    name: devotee?.name?.trim() || "Devotee",
    email: devotee?.email ?? null,
    mobile: devotee?.mobile ?? null,
    confirmedAt: at,
  };
}

export const sevaReportKeys = {
  seva: ["service_volunteers", "report"] as const,
  daily: (date: string | null) => ["daily_sevas", "report", date ?? "all"] as const,
};

/** Every seva with its confirmed volunteers, newest confirmation first. */
export function useSevaReport(enabled = true) {
  return useQuery({
    queryKey: sevaReportKeys.seva,
    enabled,
    queryFn: async (): Promise<SevaReportItem[]> => {
      const { data, error } = await supabase
        .from("services")
        .select(
          "id, title, capacity, created_at, service_volunteers(id, devotee_id, status, created_at, confirmed_at, devotee:devotees(id, name, email, mobile))",
        )
        .order("created_at", { ascending: false });
      if (error) throw error;
      type Row = {
        id: string;
        title: string;
        capacity: number | null;
        service_volunteers: {
          id: string;
          devotee_id: string;
          status: string;
          created_at: string;
          confirmed_at: string | null;
          devotee: DevoteeRef;
        }[];
      };
      return (data as unknown as Row[]).map((s) => ({
        id: s.id,
        kind: "seva" as const,
        title: s.title,
        date: null,
        startTime: null,
        endTime: null,
        capacity: s.capacity,
        offlineBooked: 0,
        participants: s.service_volunteers
          .filter((v) => v.status === "confirmed")
          .map((v) => toParticipant(v.id, v.devotee, v.devotee_id, v.confirmed_at ?? v.created_at))
          .sort((a, b) => b.confirmedAt.localeCompare(a.confirmedAt)),
      }));
    },
  });
}

/**
 * Daily Seva slots with their bookings. `date` ("YYYY-MM-DD") limits it to
 * one day's slots; null is all time (newest 400 slots).
 */
export function useDailySevaReport(date: string | null, enabled = true) {
  return useQuery({
    queryKey: sevaReportKeys.daily(date),
    enabled,
    queryFn: async (): Promise<SevaReportItem[]> => {
      let query = supabase
        .from("daily_sevas")
        .select(
          "id, title, seva_date, start_time, end_time, capacity, offline_booked, daily_seva_bookings(id, devotee_id, created_at, devotee:devotees(id, name, email, mobile))",
        )
        .order("seva_date", { ascending: false })
        .order("start_time", { ascending: true })
        .limit(400);
      if (date) query = query.eq("seva_date", date);
      const { data, error } = await query;
      if (error) throw error;
      type Row = {
        id: string;
        title: string;
        seva_date: string;
        start_time: string;
        end_time: string;
        capacity: number;
        offline_booked: number | null;
        daily_seva_bookings: { id: string; devotee_id: string; created_at: string; devotee: DevoteeRef }[];
      };
      return (data as unknown as Row[]).map((s) => ({
        id: s.id,
        kind: "daily_seva" as const,
        title: s.title,
        date: s.seva_date,
        startTime: s.start_time,
        endTime: s.end_time,
        capacity: s.capacity,
        offlineBooked: s.offline_booked ?? 0,
        participants: s.daily_seva_bookings
          .map((b) => toParticipant(b.id, b.devotee, b.devotee_id, b.created_at))
          .sort((a, b) => b.confirmedAt.localeCompare(a.confirmedAt)),
      }));
    },
  });
}

/** Confirmed volunteer counts per seva id, for the admin's seva list. */
export function useSevaConfirmedCounts(enabled: boolean) {
  return useQuery({
    queryKey: ["service_volunteers", "confirmed-counts"],
    enabled,
    queryFn: async (): Promise<Record<string, number>> => {
      const { data, error } = await supabase.from("service_volunteers").select("service_id").eq("status", "confirmed");
      if (error) throw error;
      const counts: Record<string, number> = {};
      for (const row of data) counts[row.service_id] = (counts[row.service_id] ?? 0) + 1;
      return counts;
    },
  });
}
