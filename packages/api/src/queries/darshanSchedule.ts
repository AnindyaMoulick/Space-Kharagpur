import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../client";

/**
 * One line of the temple's daily timetable. `time` is "HH:MM" on a 24-hour
 * clock; `open` says whether darshan is open from that time on (an aarti)
 * or the altar is closed.
 */
export type DarshanScheduleEntry = { time: string; label: string; open: boolean };

const SETTING_KEY = "darshan_schedule";
// Under ["app-settings"] so the live-updates channel refreshes it on change.
export const darshanScheduleKey = ["app-settings", SETTING_KEY] as const;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function clean(value: unknown): DarshanScheduleEntry[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (e): e is DarshanScheduleEntry =>
        Boolean(e) && typeof e === "object" && typeof e.time === "string" && TIME.test(e.time),
    )
    .map((e) => ({ time: e.time, label: String(e.label ?? ""), open: Boolean(e.open) }))
    .sort((a, b) => a.time.localeCompare(b.time));
}

/** The daily aarti & darshan timetable, earliest first. Readable by every signed-in devotee. */
export function useDarshanSchedule() {
  return useQuery({
    queryKey: darshanScheduleKey,
    queryFn: async (): Promise<DarshanScheduleEntry[]> => {
      const { data, error } = await supabase.from("app_settings").select("value").eq("key", SETTING_KEY).maybeSingle();
      if (error) throw error;
      return clean(data?.value);
    },
    staleTime: 10 * 60 * 1000,
  });
}

/** Replaces the whole timetable. Needs manage_darshan (or admin), enforced by RLS. */
export function useSaveDarshanSchedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (entries: DarshanScheduleEntry[]) => {
      const value = clean(entries);
      const { data: session } = await supabase.auth.getSession();
      const { error } = await supabase.from("app_settings").upsert({
        key: SETTING_KEY,
        value,
        updated_by: session.session?.user.id ?? null,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
      return value;
    },
    onSuccess: (value) => {
      queryClient.setQueryData(darshanScheduleKey, value);
    },
  });
}
