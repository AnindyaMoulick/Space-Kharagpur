#!/usr/bin/env node
// Import one year of ISKCON GCal data for Kharagpur into the app.
//
//   node scripts/vaishnava-calendar/import-gcal.mjs --year 2027 --in Kharagpur-2027.ics
//   node scripts/vaishnava-calendar/import-gcal.mjs --year 2027 --in Kharagpur-2027.csv --dry-run
//   node scripts/vaishnava-calendar/import-gcal.mjs --check
//
// Writes, unless --dry-run:
//   apps/mobile/src/data/vaishnava-calendar/kharagpur.json   (bundled offline copy; that year replaced)
//   supabase/data/vaishnava-calendar-<year>.sql              (run in the Supabase SQL editor)
//
// Stops without writing anything if validation fails. See
// docs/vaishnava-calendar.md for how to produce the GCal export.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildYear, parseCsv, parseIcs, toSql, validatePeriods, validateYear } from "./lib.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BUNDLED = join(ROOT, "apps/mobile/src/data/vaishnava-calendar/kharagpur.json");
const SQL_DIR = join(ROOT, "supabase/data");

function args(argv) {
  const out = { dryRun: false, check: false, useDescription: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--year") out.year = Number(argv[++i]);
    else if (a === "--in") out.input = argv[++i];
    else if (a === "--dry-run") out.dryRun = true;
    else if (a === "--check") out.check = true;
    else if (a === "--use-description") out.useDescription = true;
    else if (a === "--period-min-days") out.periodMinDays = Number(argv[++i]);
    else throw new Error(`Unknown argument ${a}`);
  }
  return out;
}

function readBundled() {
  return JSON.parse(readFileSync(BUNDLED, "utf8"));
}

function check() {
  const file = readBundled();
  const all = [];
  let failed = false;
  const years = Object.keys(file.years).sort();
  for (const y of years) {
    const events = file.years[y].events ?? [];
    all.push(...events);
    const errors = validateYear(events, Number(y));
    console.log(`${y}: ${events.length} events${errors.length ? `, ${errors.length} errors` : ", OK"}`);
    errors.forEach((e) => console.log(`  ERROR ${e}`));
    failed ||= errors.length > 0;
  }
  // A period that starts in the last imported year may legitimately end in
  // a year not imported yet, so these are warnings.
  validatePeriods(all).forEach((p) => console.log(`  WARN ${p}`));
  if (years.length === 0) console.log("No years imported yet.");
  process.exit(failed ? 1 : 0);
}

function main() {
  const opts = args(process.argv.slice(2));
  if (opts.check) return check();
  if (!Number.isInteger(opts.year) || opts.year < 2000 || opts.year > 2200 || !opts.input) {
    console.error("Usage: import-gcal.mjs --year <YYYY> --in <export.ics|export.csv> [--dry-run] [--use-description]");
    process.exit(2);
  }

  const text = readFileSync(opts.input, "utf8");
  const ext = extname(opts.input).toLowerCase();
  let raw;
  if (ext === ".ics" || ext === ".ical") raw = parseIcs(text, { useDescription: opts.useDescription });
  else if (ext === ".csv") raw = parseCsv(text);
  else {
    console.error(`Unsupported file type ${ext}. Export from GCal as iCalendar (.ics), or prepare a .csv (see docs).`);
    process.exit(2);
  }

  const { events, errors, warnings, notes } = buildYear(raw, opts.year, { periodMinDays: opts.periodMinDays ?? 3 });

  const counts = {};
  for (const e of events) counts[e.category] = (counts[e.category] ?? 0) + 1;
  console.log(`\n${basename(opts.input)} -> ${opts.year}: ${raw.length} lines read, ${events.length} events`);
  console.log(`  by category: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ") || "none"}`);
  notes.forEach((n) => console.log(`  note  ${n}`));
  warnings.forEach((w) => console.log(`  WARN  ${w}`));
  errors.forEach((e) => console.log(`  ERROR ${e}`));

  if (events.length === 0 && errors.length === 0) {
    errors.push(`No ${opts.year} events found — is this the right file and year?`);
    console.log(`  ERROR ${errors[errors.length - 1]}`);
  }
  if (errors.length > 0) {
    console.log("\nNothing written. Fix the errors above and run again.");
    process.exit(1);
  }

  // Full listing, to compare against the GCal output by eye.
  console.log("\n  date        category       title");
  for (const e of events) {
    const time = e.paranaStart || e.paranaEnd ? `  [${e.paranaStart ?? "…"} – ${e.paranaEnd ?? "…"}]` : "";
    console.log(`  ${e.date}  ${e.category.padEnd(13)}  ${e.title}${time}`);
  }

  if (opts.dryRun) {
    console.log("\n--dry-run: nothing written.");
    return;
  }

  const file = readBundled();
  file.years[String(opts.year)] = {
    importedAt: new Date().toISOString(),
    sourceFile: basename(opts.input),
    events,
  };
  file.years = Object.fromEntries(Object.entries(file.years).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(BUNDLED, `${JSON.stringify(file, null, 2)}\n`);

  mkdirSync(SQL_DIR, { recursive: true });
  const sqlPath = join(SQL_DIR, `vaishnava-calendar-${opts.year}.sql`);
  writeFileSync(sqlPath, toSql(events, opts.year));

  console.log(`\nWrote ${BUNDLED}`);
  console.log(`Wrote ${sqlPath}`);
  console.log("Next: run that .sql in the Supabase SQL editor, then commit both files.");
}

main();
