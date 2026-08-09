import type { Darshan, DarshanSlot } from "@space-kharagpur/api";

/**
 * Display order and approximate times for each darshan slot, following a
 * typical ISKCON temple's daily aarti schedule. Times are illustrative
 * ("about when this slot usually happens") — actual aarti times vary by
 * temple and season, they're not read from anywhere per-darshan.
 */
export const SLOT_ORDER: DarshanSlot[] = [
  "mangala_aarti",
  "shringar",
  "raj_bhoga",
  "dhoop",
  "sandhya",
  "shayana",
  "special",
];

export const SLOT_LABELS: Record<DarshanSlot, string> = {
  mangala_aarti: "Mangala Aarti",
  shringar: "Shringar",
  raj_bhoga: "Raj Bhoga",
  dhoop: "Dhoop Aarti",
  sandhya: "Sandhya Aarti",
  shayana: "Shayana Aarti",
  special: "Special Darshan",
};

export const SLOT_TIMES: Record<DarshanSlot, string> = {
  mangala_aarti: "4:30 AM",
  shringar: "7:15 AM",
  raj_bhoga: "12:30 PM",
  dhoop: "4:15 PM",
  sandhya: "7:00 PM",
  shayana: "8:30 PM",
  special: "",
};

/** "Mangala Aarti · 4:30 AM" — the gold-on-maroon slot label used on the hero and viewer overlay. */
export function formatSlotLabel(slot: DarshanSlot): string {
  const time = SLOT_TIMES[slot];
  return time ? `${SLOT_LABELS[slot]} · ${time}` : SLOT_LABELS[slot];
}

/** Darshans of a single day, in schedule order rather than upload/created_at order. */
export function sortBySlot(darshans: Darshan[]): Darshan[] {
  return [...darshans].sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
}

export const APP_SHARE_LINK = "https://spacekharagpur.app";
