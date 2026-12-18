// Date-time entry without a native picker: admins type "YYYY-MM-DD HH:mm"
// in their own local time. Kept in one place so every Forms & Attendance
// screen parses and shows dates the same way.

const pad = (n: number) => String(n).padStart(2, "0");

/** ISO timestamp -> "YYYY-MM-DD HH:mm" in local time, for an input box. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * "YYYY-MM-DD HH:mm" (or with a "T") in local time -> ISO string.
 * Returns null for blank input, undefined for input that isn't a valid date.
 */
export function fromLocalInput(text: string): string | null | undefined {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match) return undefined;
  const [, y, mo, d, h, mi] = match.map(Number) as [number, number, number, number, number, number];
  const date = new Date(y, mo - 1, d, h, mi);
  if (date.getMonth() !== mo - 1 || date.getDate() !== d || h > 23) return undefined;
  return date.toISOString();
}

/** "Sat 12 Dec 2026, 6:30 pm" — for lists and detail screens. */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Today at the next whole hour, plus `hours` — sensible defaults for a new event. */
export function nextHourPlus(hours: number): string {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1 + hours);
  return d.toISOString();
}

/** Whole years since a YYYY-MM-DD birth date, or null if blank/invalid/future. */
export function ageFromDateOfBirth(dob: string | null | undefined): number | null {
  if (!dob) return null;
  const parts = dob.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [y, m, d] = parts as [number, number, number];
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1;
  return age >= 0 ? age : null;
}
