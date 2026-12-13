import type { VaishnavaEvent, VaishnavaYear } from "@space-kharagpur/api";

/**
 * The offline copy of the Vaishnava calendar for Kharagpur.
 *
 * kharagpur.json is written by scripts/vaishnava-calendar/import-gcal.mjs —
 * never edit it by hand. sample.json holds placeholder entries (titles start
 * with "SAMPLE") and is used only in development builds, for a year that has
 * no real data, so production never shows a made-up date.
 */
type BundledFile = {
  sample?: boolean;
  years: Record<string, { events: VaishnavaEvent[] } | undefined>;
};

const real = require("./kharagpur.json") as BundledFile;
const sample: BundledFile | null = __DEV__ ? (require("./sample.json") as BundledFile) : null;

export function bundledVaishnavaYear(year: number): VaishnavaYear {
  const events = real.years[String(year)]?.events;
  if (events && events.length > 0) return { year, source: "bundled", events };
  const sampleEvents = sample?.years[String(year)]?.events;
  if (sampleEvents && sampleEvents.length > 0) return { year, source: "sample", events: sampleEvents };
  return { year, source: "none", events: [] };
}
