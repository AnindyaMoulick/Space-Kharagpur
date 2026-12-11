/**
 * Number formatting for the Video section's meta line — "184K views ·
 * today". Everything here is rendered in the mono face; see
 * videoTypography in packages/ui/src/theme.ts for why that is a rule and
 * not a preference.
 */

/** Seconds to a timecode: 1:04:09 past an hour, 4:09 below it. */
export function formatDuration(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return null;
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${minutes}:${pad(secs)}`;
}

/**
 * "12:34" or "1:02:03" back to seconds, for the chapter editor. Null when
 * the text isn't a timecode yet — which is most of the time while it is
 * being typed, so callers treat null as "not ready", not as an error.
 */
export function parseTimecode(input: string): number | null {
  const trimmed = input.trim();
  const match = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const [, hours, minutes, seconds] = match;
  const total = Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(seconds);
  return Number.isFinite(total) ? total : null;
}

/** 184000 -> "184K". Thousands and millions only; nothing here reaches a billion. */
export function formatViewCount(views: number): string {
  if (!Number.isFinite(views) || views < 0) return "0";
  if (views < 1000) return String(Math.floor(views));
  if (views < 1_000_000) {
    const thousands = views / 1000;
    return `${thousands < 10 ? thousands.toFixed(1) : Math.round(thousands)}K`;
  }
  const millions = views / 1_000_000;
  return `${millions < 10 ? millions.toFixed(1) : Math.round(millions)}M`;
}

/**
 * "today", "3 days ago", "2 months ago". Coarse on purpose: the exact
 * minute a class was published is never what someone wants from a card.
 */
export function formatPublishedAt(iso: string | null): string | null {
  if (!iso) return null;
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return null;

  const days = Math.floor((Date.now() - then) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 30) {
    const weeks = Math.floor(days / 7);
    return `${weeks} week${weeks === 1 ? "" : "s"} ago`;
  }
  if (days < 365) {
    const months = Math.floor(days / 30);
    return `${months} month${months === 1 ? "" : "s"} ago`;
  }
  const years = Math.floor(days / 365);
  return `${years} year${years === 1 ? "" : "s"} ago`;
}
