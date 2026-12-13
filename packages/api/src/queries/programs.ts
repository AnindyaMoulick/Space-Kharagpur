import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import type { Program } from "../types";
import { istToday } from "./homeContent";

/**
 * "Program Information" on home: weekly and one-date temple programs.
 * Admin-managed; RLS refuses writes from anyone else (see
 * supabase/migrations/2026-12-15-home-programs.sql). No images.
 */

export const programKeys = {
  all: ["programs"] as const,
};

/** Every program. Order for display with programsThisWeek / splitPrograms. */
export function usePrograms() {
  return useQuery({
    queryKey: programKeys.all,
    queryFn: async (): Promise<Program[]> => {
      const { data, error } = await supabase.from("programs").select("*").order("start_time", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 60_000,
  });
}

/** YYYY-MM-DD plus `days`, as a calendar date (no time-zone shifts). */
function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export type ProgramOccurrence = { program: Program; date: string };

/**
 * What's on in the next 7 days (today included), soonest first: each weekly
 * program on its next weekday, plus one-date programs that fall in the window.
 */
export function programsThisWeek(all: readonly Program[], today = istToday()): ProgramOccurrence[] {
  const end = addDays(today, 6);
  const todayWeekday = weekdayOf(today);
  const out: ProgramOccurrence[] = [];
  for (const program of all) {
    if (program.weekday !== null) {
      out.push({ program, date: addDays(today, (program.weekday - todayWeekday + 7) % 7) });
    } else if (program.program_date && program.program_date >= today && program.program_date <= end) {
      out.push({ program, date: program.program_date });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.program.start_time.localeCompare(b.program.start_time));
}

/**
 * See All tabs. Weekly: by weekday (Sunday first), then time. Upcoming:
 * one-date programs from today on, soonest first. Past: most recent first.
 */
export function splitPrograms(all: readonly Program[], today = istToday()) {
  const byTime = (a: Program, b: Program) => a.start_time.localeCompare(b.start_time);
  const weekly = all.filter((p) => p.weekday !== null).sort((a, b) => (a.weekday ?? 0) - (b.weekday ?? 0) || byTime(a, b));
  const dated = all.filter((p) => p.program_date !== null);
  const upcoming = dated
    .filter((p) => (p.program_date as string) >= today)
    .sort((a, b) => (a.program_date as string).localeCompare(b.program_date as string) || byTime(a, b));
  const past = dated
    .filter((p) => (p.program_date as string) < today)
    .sort((a, b) => (b.program_date as string).localeCompare(a.program_date as string) || byTime(a, b));
  return { weekly, upcoming, past };
}

export type SaveProgramInput = {
  /** Present when editing. */
  existing?: Program;
  title: string;
  /** Set for a weekly program, else null. */
  weekday: number | null;
  /** Set for a one-date program, else null. */
  programDate: string | null;
  startTime: string;
  endTime: string | null;
  venue: string | null;
  details: string | null;
};

export function useSaveProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SaveProgramInput) => {
      const fields = {
        title: input.title,
        weekday: input.weekday,
        program_date: input.programDate,
        start_time: input.startTime,
        end_time: input.endTime,
        venue: input.venue,
        details: input.details,
      };
      const query = input.existing
        ? supabase.from("programs").update(fields).eq("id", input.existing.id)
        : supabase.from("programs").insert(fields);
      const { data, error } = await query.select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: programKeys.all }),
  });
}

export function useDeleteProgram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (program: Program) => {
      const { error } = await supabase.from("programs").delete().eq("id", program.id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: programKeys.all }),
  });
}
