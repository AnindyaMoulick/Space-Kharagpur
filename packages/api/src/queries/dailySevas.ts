import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";
import type { BookedSeva, DailySeva, ScheduledSeva } from "../types";

/**
 * Daily Seva Schedule reads/writes.
 *
 * Two things are worth knowing before changing anything here:
 *
 *   1. **Reads go through RPCs, not table selects.** `daily_seva_bookings`
 *      RLS only shows a devotee their own rows, so "5 of 10 booked" is
 *      invisible to a client-side count — it has to come from the security
 *      definer functions (see supabase/schema.sql).
 *   2. **Booking goes through book_daily_seva(), never a plain insert.** The
 *      function locks the seva row while it counts, which is what stops two
 *      devotees tapping the last slot at once from both getting it.
 */

export const dailySevaKeys = {
  all: ["daily_sevas"] as const,
  byDate: (date: string) => ["daily_sevas", "date", date] as const,
  myBookings: ["daily_sevas", "my_bookings"] as const,
};

/**
 * Throttle the client-side cleanup trigger to at most once every 6 hours per
 * app session. The DB also cleans up on insert and via pg_cron when enabled;
 * this guarantees backdated daily sevas & bookings are deleted even during
 * quiet periods.
 */
const CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000;
let lastDailySevaCleanupAt = 0;

async function triggerPastDailySevaCleanupIfDue(): Promise<void> {
  const now = Date.now();
  if (now - lastDailySevaCleanupAt < CLEANUP_INTERVAL_MS) return;
  lastDailySevaCleanupAt = now;
  try {
    await supabase.rpc("cleanup_past_daily_sevas");
  } catch {
    // Best-effort: older live DBs before the migration still load daily sevas cleanly.
  }
}

export async function fetchSevasForDate(date: string): Promise<ScheduledSeva[]> {
  await triggerPastDailySevaCleanupIfDue();
  const { data, error } = await supabase.rpc("daily_sevas_for_date", { p_date: date });
  if (error) throw error;
  return data ?? [];
}

export function useSevasForDate(date: string | undefined) {
  return useQuery({
    queryKey: dailySevaKeys.byDate(date ?? ""),
    queryFn: () => fetchSevasForDate(date as string),
    enabled: Boolean(date),
  });
}

export async function fetchMyBookings(): Promise<BookedSeva[]> {
  await triggerPastDailySevaCleanupIfDue();
  const { data, error } = await supabase.rpc("my_daily_seva_bookings", {});
  if (error) throw error;
  return data ?? [];
}

export function useMyDailySevaBookings() {
  return useQuery({ queryKey: dailySevaKeys.myBookings, queryFn: fetchMyBookings });
}

/**
 * Optimistic book — the card flips to "BOOKED" and the slot counter ticks up
 * before the round trip finishes, and rolls back if the server refuses (full,
 * already booked, day passed). Only the schedule cache is patched by hand;
 * My Bookings is refetched on settle, since it needs the booking id the
 * server assigns.
 */
export function useBookDailySeva() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (seva: ScheduledSeva) => {
      const { data, error } = await supabase.rpc("book_daily_seva", { p_seva_id: seva.id });
      if (error) throw error;
      return data;
    },
    onMutate: async (seva) => {
      const key = dailySevaKeys.byDate(seva.seva_date);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ScheduledSeva[]>(key);

      queryClient.setQueryData<ScheduledSeva[]>(key, (current) =>
        (current ?? []).map((row) =>
          row.id === seva.id
            ? { ...row, slots_booked: row.slots_booked + 1, is_booked_by_me: true }
            : row,
        ),
      );

      return { previous, key };
    },
    onError: (_error, _seva, context) => {
      if (!context) return;
      queryClient.setQueryData(context.key, context.previous);
    },
    onSettled: (_data, _error, seva) => {
      queryClient.invalidateQueries({ queryKey: dailySevaKeys.byDate(seva.seva_date) });
      queryClient.invalidateQueries({ queryKey: dailySevaKeys.myBookings });
    },
  });
}

/**
 * Cancel, releasing the slot back to the schedule. A plain delete rather than
 * an RPC — daily_seva_bookings_delete already scopes a devotee to their own
 * row, so there's nothing for a security definer function to add.
 *
 * Takes the whole booking, not just its id, because the optimistic rollback
 * needs the seva's date to know which schedule cache to patch.
 */
export function useCancelDailySevaBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (booking: BookedSeva) => {
      const { error } = await supabase
        .from("daily_seva_bookings")
        .delete()
        .eq("id", booking.booking_id);
      if (error) throw error;
      return booking;
    },
    onMutate: async (booking) => {
      const scheduleKey = dailySevaKeys.byDate(booking.seva_date);
      await Promise.all([
        queryClient.cancelQueries({ queryKey: scheduleKey }),
        queryClient.cancelQueries({ queryKey: dailySevaKeys.myBookings }),
      ]);

      const previousSchedule = queryClient.getQueryData<ScheduledSeva[]>(scheduleKey);
      const previousBookings = queryClient.getQueryData<BookedSeva[]>(dailySevaKeys.myBookings);

      queryClient.setQueryData<ScheduledSeva[]>(scheduleKey, (current) =>
        (current ?? []).map((row) =>
          row.id === booking.id
            ? { ...row, slots_booked: Math.max(0, row.slots_booked - 1), is_booked_by_me: false }
            : row,
        ),
      );
      queryClient.setQueryData<BookedSeva[]>(dailySevaKeys.myBookings, (current) =>
        (current ?? []).filter((row) => row.booking_id !== booking.booking_id),
      );

      return { previousSchedule, previousBookings, scheduleKey };
    },
    onError: (_error, _booking, context) => {
      if (!context) return;
      queryClient.setQueryData(context.scheduleKey, context.previousSchedule);
      queryClient.setQueryData(dailySevaKeys.myBookings, context.previousBookings);
    },
    onSettled: (_data, _error, booking) => {
      queryClient.invalidateQueries({ queryKey: dailySevaKeys.byDate(booking.seva_date) });
      queryClient.invalidateQueries({ queryKey: dailySevaKeys.myBookings });
    },
  });
}

export type CreateDailySevaInput = Pick<
  DailySeva,
  | "seva_date"
  | "shift"
  | "title"
  | "category"
  | "subcategory"
  | "start_time"
  | "end_time"
  | "capacity"
  | "eligibility"
  | "is_urgent"
>;

const SHIFT_ORDER: Record<string, number> = { morning: 1, midday: 2, evening: 3 };

/** Mirrors daily_sevas_for_date()'s ORDER BY, so a locally inserted row lands where the server would put it. */
function compareScheduled(a: ScheduledSeva, b: ScheduledSeva): number {
  const byShift = (SHIFT_ORDER[a.shift] ?? 0) - (SHIFT_ORDER[b.shift] ?? 0);
  if (byShift !== 0) return byShift;
  if (a.start_time !== b.start_time) return a.start_time < b.start_time ? -1 : 1;
  return a.created_at < b.created_at ? -1 : 1;
}

/**
 * Admin only — RLS rejects the insert for anyone else.
 *
 * The insert returns the full row, so the new card is written straight into
 * the day's cache rather than waiting on a refetch. Invalidating alone was
 * not enough: if the follow-up read is slow, offline, or the day isn't the
 * one being viewed, the admin taps "Add" and the schedule appears unchanged.
 */
export function useCreateDailySeva() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateDailySevaInput & { created_by?: string | null }) => {
      const { data, error } = await supabase.from("daily_sevas").insert(input).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      const key = dailySevaKeys.byDate(data.seva_date);
      queryClient.setQueryData<ScheduledSeva[]>(key, (current) => {
        // Nothing cached for that day yet — the invalidate below fetches the
        // whole list, and seeding a one-row cache here would only flicker.
        if (!current) return current;
        // offline_booked is the row's starting occupancy (desk signups), and
        // it's the one field daily_sevas_for_date() folds away rather than
        // returning — so it becomes slots_booked here, not a dropped field.
        const { offline_booked, ...rest } = data;
        const row: ScheduledSeva = { ...rest, slots_booked: offline_booked, is_booked_by_me: false };
        return [...current.filter((existing) => existing.id !== row.id), row].sort(compareScheduled);
      });
      queryClient.invalidateQueries({ queryKey: key });
    },
  });
}

/**
 * Admin only, and allowed at any time — including on a seva devotees have
 * already booked. Their booking rows cascade away with it, and My Bookings is
 * invalidated so the reservation disappears there too rather than pointing at
 * a seva that no longer exists.
 */
export function useDeleteDailySeva() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (seva: Pick<ScheduledSeva, "id" | "seva_date">) => {
      const { error } = await supabase.from("daily_sevas").delete().eq("id", seva.id);
      if (error) throw error;
      return seva;
    },
    onSuccess: (seva) => {
      queryClient.invalidateQueries({ queryKey: dailySevaKeys.byDate(seva.seva_date) });
      queryClient.invalidateQueries({ queryKey: dailySevaKeys.myBookings });
    },
  });
}
