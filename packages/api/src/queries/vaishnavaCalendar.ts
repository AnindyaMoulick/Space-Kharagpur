import { useQuery } from "@tanstack/react-query";
import { supabase } from "../client";
import type { VaishnavaCategory, VaishnavaEventRow } from "../types";

/**
 * One Vaishnava calendar entry, in the app's shape. Same fields as the
 * bundled JSON (apps/mobile/src/data/vaishnava-calendar/) so remote rows and
 * the offline copy are interchangeable.
 */
export type VaishnavaEvent = {
  id: string;
  /** YYYY-MM-DD, IST calendar date. */
  date: string;
  title: string;
  category: VaishnavaCategory;
  /** "HH:MM" IST. Break-fast entries only. */
  paranaStart?: string | null;
  paranaEnd?: string | null;
  /** Shared by the "… begins" and "… ends" entries of a month-long period. */
  periodId?: string | null;
  /** Lower comes first within a day. */
  sortOrder: number;
};

/**
 * Where a year's events came from. `sample` is the development-only
 * placeholder file — never real dates (see docs/vaishnava-calendar.md).
 */
export type VaishnavaSource = "remote" | "bundled" | "sample" | "none";

export type VaishnavaYear = { year: number; source: VaishnavaSource; events: VaishnavaEvent[] };

export const vaishnavaCalendarKeys = {
  all: ["vaishnava-calendar"] as const,
  year: (year: number) => ["vaishnava-calendar", year] as const,
};

const PAGE = 1000;

function fromRow(row: VaishnavaEventRow): VaishnavaEvent {
  return {
    id: row.id,
    date: row.date,
    title: row.title,
    category: row.category,
    paranaStart: row.parana_start,
    paranaEnd: row.parana_end,
    periodId: row.period_id,
    sortOrder: row.sort_order,
  };
}

/** Every row for one calendar year, paged past PostgREST's row cap. */
export async function fetchVaishnavaEvents(year: number): Promise<VaishnavaEvent[]> {
  const rows: VaishnavaEventRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("vaishnava_events")
      .select("*")
      .gte("date", `${year}-01-01`)
      .lte("date", `${year}-12-31`)
      .order("date", { ascending: true })
      .order("sort_order", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return rows.map(fromRow);
}

/**
 * One year of the calendar.
 *
 * Shows `fallback(year)` (the bundled copy) at once, then refreshes from
 * Supabase in the background. The remote table wins when it has any rows
 * for the year; a year the table doesn't have yet keeps the bundled copy.
 * Offline, the fetch fails and the cached or bundled data stays on screen.
 * The persisted React Query cache (see app/_layout.tsx) keeps the last
 * remote copy across restarts.
 */
export function useVaishnavaYear(year: number, fallback: (year: number) => VaishnavaYear) {
  return useQuery({
    queryKey: vaishnavaCalendarKeys.year(year),
    queryFn: async (): Promise<VaishnavaYear> => {
      const events = await fetchVaishnavaEvents(year);
      return events.length > 0 ? { year, source: "remote", events } : fallback(year);
    },
    initialData: () => fallback(year),
    // Treat the bundled copy as stale, so it is always checked once.
    initialDataUpdatedAt: 0,
    staleTime: 1000 * 60 * 60 * 6,
    retry: 1,
  });
}
