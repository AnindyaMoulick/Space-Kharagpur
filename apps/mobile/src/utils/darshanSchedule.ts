import { useEffect, useState } from "react";
import type { DarshanScheduleEntry } from "@space-kharagpur/api";

export type DarshanStatus = {
  isOpen: boolean;
  /** The entry in effect right now (null when the timetable is empty). */
  current: DarshanScheduleEntry | null;
  /** The next time darshan opens or closes (null if it never changes). */
  nextChange: DarshanScheduleEntry | null;
};

function minutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/**
 * Open or closed right now, by the phone's clock. The timetable repeats
 * daily, so before the first entry the previous evening's last entry is
 * still in effect.
 */
export function darshanStatusAt(entries: DarshanScheduleEntry[], now: Date): DarshanStatus {
  if (entries.length === 0) return { isOpen: false, current: null, nextChange: null };
  const nowMin = now.getHours() * 60 + now.getMinutes();
  let currentIndex = -1;
  entries.forEach((e, i) => {
    if (minutes(e.time) <= nowMin) currentIndex = i;
  });
  if (currentIndex === -1) currentIndex = entries.length - 1;
  const current = entries[currentIndex] ?? null;
  const isOpen = Boolean(current?.open);

  let nextChange: DarshanScheduleEntry | null = null;
  for (let step = 1; step <= entries.length; step++) {
    const e = entries[(currentIndex + step) % entries.length];
    if (e && e.open !== isOpen) {
      nextChange = e;
      break;
    }
  }
  return { isOpen, current, nextChange };
}

/** "16:15" → "4:15 PM". */
export function formatScheduleTime(time: string): string {
  const [h = 0, m = 0] = time.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, "0")} ${suffix}`;
}

/**
 * Reads what an admin typed: "4:30", "4:30 am", "4.30pm", "16:15", "1615".
 * Returns "HH:MM" (24 h) or null if it isn't a time.
 */
export function parseScheduleTime(input: string): string | null {
  const text = input.trim().toLowerCase().replace(/\s+/g, "");
  const match = /^(\d{1,2})(?:[:.]?(\d{2}))?(am|pm|a|p)?$/.exec(text);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? "0");
  const meridiem = match[3];
  if (minute > 59) return null;
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    if (meridiem.startsWith("p") && hour !== 12) hour += 12;
    if (meridiem.startsWith("a") && hour === 12) hour = 0;
  } else if (hour > 23) {
    return null;
  }
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** The darshan status, recomputed every minute. */
export function useDarshanStatus(entries: DarshanScheduleEntry[] | undefined): DarshanStatus {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30 * 1000);
    return () => clearInterval(id);
  }, []);
  return darshanStatusAt(entries ?? [], now);
}

/** Title and chip text for the home screen's status card. */
export function darshanBannerText(status: DarshanStatus, hasSchedule: boolean): { title: string; pill?: string } {
  if (!hasSchedule) return { title: "Darshan Schedule", pill: "Tap to see today's timings" };
  const title = status.isOpen ? "Darshan is Open Now!" : "Darshan is Closed Now";
  if (!status.nextChange) return { title };
  const at = formatScheduleTime(status.nextChange.time);
  return {
    title,
    pill: status.isOpen ? `Next: Darshan will close at ${at}` : `Next: Darshan opens at ${at} – ${status.nextChange.label}`,
  };
}
