import type { ScheduledSeva, SevaCategory, SevaEligibility, SevaShift } from "@space-kharagpur/api";
import { colors } from "@space-kharagpur/ui";

/**
 * Everything the Daily Seva screens need to turn database enums into the
 * words and colors on the cards. Kept out of the components so the schedule
 * tab, My Bookings tab, and the admin form all label a shift identically.
 */

export const SHIFTS: Array<{ key: SevaShift; label: string; window: string }> = [
  { key: "morning", label: "MORNING SHIFT", window: "5:00 AM - 8:00 AM" },
  { key: "midday", label: "MID-DAY SHIFT", window: "11:00 AM - 2:00 PM" },
  { key: "evening", label: "EVENING SHIFT", window: "5:30 PM - 8:30 PM" },
];

/** The default clock window for each shift, prefilled in the admin form. */
export const SHIFT_DEFAULT_TIMES: Record<SevaShift, { start: string; end: string }> = {
  morning: { start: "05:00", end: "08:00" },
  midday: { start: "11:00", end: "14:00" },
  evening: { start: "17:30", end: "20:30" },
};

export const SHIFT_LABELS: Record<SevaShift, string> = {
  morning: "Morning",
  midday: "Mid-Day",
  evening: "Evening",
};

export const CATEGORY_LABELS: Record<SevaCategory, string> = {
  altar: "Altar",
  kitchen_prep: "Kitchen Prep",
  kitchen_cleaning: "Kitchen Cleaning",
  maintenance: "Maintenance",
};

export const ELIGIBILITY_LABELS: Record<SevaEligibility, string> = {
  open_to_all: "Open to All",
  experienced_only: "Experienced Only",
  pujari_approval: "Pujari Approval Required",
};

export const CATEGORY_OPTIONS = (Object.keys(CATEGORY_LABELS) as SevaCategory[]).map((value) => ({
  value,
  label: CATEGORY_LABELS[value],
}));

export const SHIFT_OPTIONS = (Object.keys(SHIFT_LABELS) as SevaShift[]).map((value) => ({
  value,
  label: SHIFT_LABELS[value],
}));

export const ELIGIBILITY_OPTIONS = (Object.keys(ELIGIBILITY_LABELS) as SevaEligibility[]).map(
  (value) => ({ value, label: ELIGIBILITY_LABELS[value] }),
);

/** Eligibility badge tint — the two gated ones read as "check before you tap". */
export const ELIGIBILITY_COLORS: Record<SevaEligibility, { background: string; text: string }> = {
  open_to_all: { background: colors.neutral[100], text: colors.neutral[600] },
  experienced_only: { background: colors.gold[100], text: colors.gold[700] },
  pujari_approval: { background: colors.saffron[100], text: colors.saffron[700] },
};

export type SevaStatus = "full" | "urgent" | "open";

/**
 * The status tag on the card. `is_urgent` is an admin flag rather than a fill
 * threshold — a half-empty slot is only urgent if the temple says the seva
 * can't run short-staffed. Full always wins over urgent: once there's no room
 * left, "URGENT NEED" would be asking for volunteers who can't sign up.
 */
export function sevaStatus(seva: Pick<ScheduledSeva, "slots_booked" | "capacity" | "is_urgent">): SevaStatus {
  if (seva.slots_booked >= seva.capacity) return "full";
  if (seva.is_urgent) return "urgent";
  return "open";
}

export const STATUS_STYLES: Record<SevaStatus, { label: string; background: string; text: string }> = {
  full: { label: "FULL", background: colors.neutral[200], text: colors.neutral[700] },
  urgent: { label: "URGENT NEED", background: "rgba(181, 52, 31, 0.12)", text: colors.semantic.danger },
  open: { label: "OPEN", background: "rgba(18, 161, 80, 0.12)", text: colors.semantic.success },
};

/**
 * "05:00:00" (postgres `time`) → "5:00 AM". Accepts "05:00" too, which is
 * what the admin form's time field produces before it's saved.
 */
export function formatTime(value: string): string {
  const [rawHours, rawMinutes] = value.split(":");
  const hours = Number.parseInt(rawHours ?? "0", 10);
  const minutes = rawMinutes ?? "00";
  const suffix = hours >= 12 ? "PM" : "AM";
  const displayHours = hours % 12 === 0 ? 12 : hours % 12;
  return `${displayHours}:${minutes} ${suffix}`;
}

export function formatTimeRange(start: string, end: string): string {
  return `${formatTime(start)} - ${formatTime(end)}`;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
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
];

/**
 * Local-calendar date key ("YYYY-MM-DD"). Deliberately not
 * `toISOString().slice(0, 10)` — that converts to UTC first, so anywhere east
 * of Greenwich in the evening it hands back *tomorrow's* date and the
 * schedule silently loads the wrong day.
 */
export function toDateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export type RibbonDay = {
  key: string;
  /** "Mon" */
  weekday: string;
  /** "20" */
  dayOfMonth: string;
  isToday: boolean;
};

/**
 * The date ribbon's days: a couple of days back so yesterday's schedule is
 * still reachable, then two weeks forward. Today sits third so it reads as
 * the middle of a week, not the left edge.
 */
export function buildDateRibbon(daysBefore = 2, daysAfter = 13): RibbonDay[] {
  const today = new Date();
  const todayKey = toDateKey(today);
  const days: RibbonDay[] = [];

  for (let offset = -daysBefore; offset <= daysAfter; offset += 1) {
    // Constructing from y/m/d (not by adding milliseconds) keeps this correct
    // across a DST boundary, where a "day" isn't always 24 hours.
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    const key = toDateKey(date);
    days.push({
      key,
      weekday: WEEKDAYS[date.getDay()],
      dayOfMonth: String(date.getDate()),
      isToday: key === todayKey,
    });
  }

  return days;
}

/** "2026-08-11" → "Tuesday, 11 August" — the line under the date ribbon. */
export function formatFullDate(dateKey: string): string {
  const [year, month, day] = dateKey.split("-").map((part) => Number.parseInt(part, 10));
  const date = new Date(year, month - 1, day);
  const weekday = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][
    date.getDay()
  ];
  return `${weekday}, ${day} ${MONTHS[month - 1]}`;
}

/** "2026-08-11" → "Tue 11 Aug" — the compact form on a My Bookings card. */
export function formatShortDate(dateKey: string): string {
  const [year, month, day] = dateKey.split("-").map((part) => Number.parseInt(part, 10));
  const date = new Date(year, month - 1, day);
  return `${WEEKDAYS[date.getDay()]} ${day} ${MONTHS[month - 1].slice(0, 3)}`;
}
