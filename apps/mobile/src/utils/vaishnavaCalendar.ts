import type { VaishnavaCategory, VaishnavaEvent } from "@space-kharagpur/api";

/** How many years the Events screen offers: this year and the next four. */
export const YEAR_SPAN = 5;

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** IST is UTC+05:30 all year (India has no daylight saving). */
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

/**
 * Development-only clock override for testing the rolling years, e.g.
 * EXPO_PUBLIC_CALENDAR_TODAY=2027-03-01 in apps/mobile/.env. Ignored in
 * release builds.
 */
function devToday(): { year: number; month: number } | null {
  if (!__DEV__) return null;
  const raw = process.env.EXPO_PUBLIC_CALENDAR_TODAY;
  const m = raw ? /^(\d{4})-(\d{2})/.exec(raw) : null;
  if (!m) return null;
  const month = Number(m[2]) - 1;
  return month >= 0 && month < 12 ? { year: Number(m[1]), month } : null;
}

/** Today's year and month (0–11) in Asia/Kolkata, whatever the phone's zone. */
export function todayInIST(now: Date = new Date()): { year: number; month: number } {
  const override = devToday();
  if (override) return override;
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  return { year: ist.getUTCFullYear(), month: ist.getUTCMonth() };
}

/** [current, current+1, … current+4]. 2026 → 2026–2030; 2027 → 2027–2031. */
export function rollingYears(currentYear: number): number[] {
  return Array.from({ length: YEAR_SPAN }, (_, i) => currentYear + i);
}

/**
 * Tier per category, used when an entry has no explicit sortOrder and as
 * the first key when sorting a day: festival / appearance first, then
 * disappearance, Ekadasi, break fast, other.
 */
export const CATEGORY_RANK: Record<VaishnavaCategory, number> = {
  festival: 10,
  appearance: 20,
  disappearance: 30,
  ekadasi: 40,
  breakfast: 50,
  other: 60,
};

export const CATEGORY_LABEL: Record<VaishnavaCategory, string> = {
  festival: "Festival",
  appearance: "Appearance",
  disappearance: "Disappearance",
  ekadasi: "Ekadasi",
  breakfast: "Break fast",
  other: "Other",
};

/** Small glyph per category, in the same emoji style as the home tiles. */
export const CATEGORY_ICON: Record<VaishnavaCategory, string> = {
  festival: "🪔",
  appearance: "🪷",
  disappearance: "🌸",
  ekadasi: "🌙",
  breakfast: "🍽️",
  other: "📿",
};

export type DayGroup = {
  date: string;
  /** 0–11. */
  month: number;
  day: number;
  year: number;
  /** Most important first. */
  events: VaishnavaEvent[];
};

export type MonthSection = { month: number; title: string; data: DayGroup[] };

function compareWithinDay(a: VaishnavaEvent, b: VaishnavaEvent): number {
  return (
    CATEGORY_RANK[a.category] - CATEGORY_RANK[b.category] ||
    a.sortOrder - b.sortOrder ||
    a.title.localeCompare(b.title)
  );
}

/** One group per date, dates ascending, each day's events in display order. */
export function groupByDay(events: readonly VaishnavaEvent[]): DayGroup[] {
  const byDate = new Map<string, VaishnavaEvent[]>();
  for (const event of events) {
    const list = byDate.get(event.date);
    if (list) list.push(event);
    else byDate.set(event.date, [event]);
  }
  return [...byDate.keys()].sort().map((date) => {
    const [y, m, d] = date.split("-").map(Number) as [number, number, number];
    return { date, year: y, month: m - 1, day: d, events: (byDate.get(date) ?? []).sort(compareWithinDay) };
  });
}

/** Sections for the list: one month, or (month = null, "All") every month that has events. */
export function sectionsFor(days: readonly DayGroup[], month: number | null): MonthSection[] {
  if (month != null) {
    const data = days.filter((d) => d.month === month);
    return data.length > 0 ? [{ month, title: MONTH_NAMES[month] ?? "", data }] : [];
  }
  const sections: MonthSection[] = [];
  for (const day of days) {
    const last = sections[sections.length - 1];
    if (last && last.month === day.month) last.data.push(day);
    else sections.push({ month: day.month, title: MONTH_NAMES[day.month] ?? "", data: [day] });
  }
  return sections;
}

/** "Break fast 07:12 – 10:53" (24-hour IST); one-sided windows read "after" / "before". */
export function formatParana(event: VaishnavaEvent): string | null {
  const { paranaStart: start, paranaEnd: end } = event;
  if (start && end) return `Break fast ${start} – ${end}`;
  if (start) return `Break fast after ${start}`;
  if (end) return `Break fast before ${end}`;
  return null;
}

export function moreEventsLabel(extra: number): string {
  return extra === 1 ? "1 More Event" : `${extra} More Events`;
}
