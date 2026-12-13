// Pure functions behind import-gcal.mjs: read a GCal export, turn it into
// calendar entries, validate them. No file system access here, so it can be
// tested directly (lib.test.mjs).

import { CATEGORIES, CATEGORY_RANK, NOISE, RULES, TITHIS } from "./categories.mjs";

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

// ---------------------------------------------------------------------------
// Readers. Each returns raw lines: { date: "YYYY-MM-DD", text, paranaStart?, paranaEnd? }
// ---------------------------------------------------------------------------

/** iCalendar (.ics), as exported by GCal or any GCal-based calendar site. */
export function parseIcs(text, { useDescription = false } = {}) {
  // Unfold: a line starting with a space or tab continues the previous one.
  const lines = text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const raw = [];
  let event = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") {
      event = {};
      continue;
    }
    if (line === "END:VEVENT") {
      if (event?.date) {
        const parts = splitIcsText(event.summary ?? "");
        // Parana is sometimes only in the description; take break-fast lines
        // from there always, every line only when asked to.
        for (const d of splitIcsText(event.description ?? "")) {
          if (useDescription || /break\s*fast|p[aā]ra[nṇ]a/i.test(d)) parts.push(d);
        }
        for (const p of parts) raw.push({ date: event.date, text: p });
      }
      event = null;
      continue;
    }
    if (!event) continue;
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const head = line.slice(0, colon);
    const value = line.slice(colon + 1);
    const name = head.split(";")[0].toUpperCase();
    if (name === "DTSTART") event.date = icsDate(head, value);
    else if (name === "SUMMARY") event.summary = value;
    else if (name === "DESCRIPTION") event.description = value;
  }
  return raw;
}

function splitIcsText(value) {
  return value
    .replace(/\\n/gi, "\n")
    .replace(/\\([,;\\])/g, "$1")
    .split(/\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** DTSTART value -> IST calendar date. A UTC time ("…Z") is shifted to IST. */
export function icsDate(head, value) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, hh, mi, , z] = m;
  if (hh && z) {
    const utc = Date.UTC(+y, +mo - 1, +d, +hh, +mi);
    const ist = new Date(utc + IST_OFFSET_MS);
    return ist.toISOString().slice(0, 10);
  }
  // All-day (VALUE=DATE), floating, or TZID=Asia/Kolkata: the date as written.
  void head;
  return `${y}-${mo}-${d}`;
}

/**
 * CSV with a header row: date,title[,category,paranaStart,paranaEnd]. date
 * is YYYY-MM-DD (or DD-MM-YYYY / DD/MM/YYYY); times "HH:MM". category is
 * optional; when given it must be one of CATEGORIES and overrides the rules.
 */
export function parseCsv(text) {
  const rows = csvRows(text.replace(/^﻿/, ""));
  if (rows.length === 0) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name) => header.indexOf(name.toLowerCase());
  const di = col("date");
  const ti = col("title");
  if (di < 0 || ti < 0) throw new Error('CSV needs a header row with at least "date" and "title" columns.');
  const ci = col("category");
  const ps = col("paranaStart");
  const pe = col("paranaEnd");
  return rows
    .slice(1)
    .filter((r) => r.some((c) => c.trim()))
    .map((r) => ({
      date: csvDate(r[di] ?? ""),
      text: (r[ti] ?? "").trim(),
      category: ci >= 0 ? (r[ci] ?? "").trim() || undefined : undefined,
      paranaStart: ps >= 0 ? (r[ps] ?? "").trim() || undefined : undefined,
      paranaEnd: pe >= 0 ? (r[pe] ?? "").trim() || undefined : undefined,
    }));
}

function csvDate(s) {
  const t = s.trim();
  if (DATE_RE.test(t)) return t;
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(t);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : t;
}

function csvRows(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Cleaning and classification
// ---------------------------------------------------------------------------

/** Trim, collapse spaces, " - " -> " – ", no leading/trailing dashes or colons. */
export function cleanTitle(s) {
  return s
    .replace(/\s+/g, " ")
    .replace(/\s+(?:--|[-–—])\s+/g, " – ")
    .replace(/^[\s\-–—:,;.]+/, "")
    .replace(/[\s\-–—:,;]+$/, "")
    .trim();
}

export function isNoise(text) {
  return NOISE.some((re) => re.test(text.trim()));
}

export function classify(title) {
  for (const rule of RULES) if (rule.test.test(title)) return rule.category;
  return null;
}

/** "7:12", "07.12", "7:12 PM" -> "HH:MM" (24-hour), else null. */
export function normaliseTime(s) {
  const m = /^(\d{1,2})[:.](\d{2})\s*(am|pm)?$/i.exec(String(s).trim());
  if (!m) return null;
  let h = +m[1];
  const min = +m[2];
  const ap = m[3]?.toLowerCase();
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/**
 * A GCal break-fast line, e.g. "Break fast 07:12 - 10:53 (Trayodasi)",
 * "Break fast after 06:40", "Dvadasi: Break fast before 09:58".
 */
export function parseParana(text) {
  const times = [...text.matchAll(/(\d{1,2}[:.]\d{2})(\s*(?:am|pm))?/gi)].map((m) => normaliseTime(m[1] + (m[2] ?? "")));
  let start = null;
  let end = null;
  if (times.length >= 2) [start, end] = times;
  else if (times.length === 1) {
    if (/\b(before|till|until|by)\b/i.test(text)) end = times[0];
    else start = times[0];
  }
  let tithi = null;
  let at = Infinity;
  for (const [name, re] of TITHIS) {
    const m = re.exec(text);
    if (m && m.index < at) {
      tithi = name;
      at = m.index;
    }
  }
  return { start, end, tithi };
}

export function slug(s) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function addDays(date, n) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------

/**
 * Raw lines -> calendar entries for `year`.
 * Returns { events, errors, warnings, notes }. `errors` non-empty = do not import.
 */
export function buildYear(raw, year, { periodMinDays = 3 } = {}) {
  const errors = [];
  const warnings = [];
  const notes = [];
  const lines = [];

  // 1. Drop noise; fold "(Fast till noon)"-style lines into the line before.
  for (const r of raw) {
    if (!r.date || !DATE_RE.test(r.date)) {
      errors.push(`Unreadable date "${r.date}" for "${r.text}"`);
      continue;
    }
    if (!r.date.startsWith(`${year}-`)) continue; // exports often spill into the next year
    const text = cleanTitle(r.text ?? "");
    if (!text || isNoise(text)) continue;
    const prev = lines[lines.length - 1];
    if (/^\(.*\)$/.test(text) && prev && prev.date === r.date) {
      prev.text = `${prev.text} ${text}`;
      continue;
    }
    lines.push({ ...r, text });
  }

  // 2. Classify; shape break-fast entries.
  const entries = [];
  const unclassified = new Set();
  for (const l of lines) {
    if (l.category && !CATEGORIES.includes(l.category)) {
      errors.push(`${l.date}: category "${l.category}" for "${l.text}" is not one of ${CATEGORIES.join(", ")}`);
      continue;
    }
    const category = l.category || classify(l.text);
    if (!category) {
      unclassified.add(l.text);
      continue;
    }
    if (category === "breakfast") {
      const p = parseParana(l.text);
      const start = l.paranaStart ? normaliseTime(l.paranaStart) : p.start;
      const end = l.paranaEnd ? normaliseTime(l.paranaEnd) : p.end;
      // Keep the real tithi in the title; never assume Dvadasi.
      const title = p.tithi ? `${p.tithi} – Break fast` : "Break fast";
      if (!p.tithi) warnings.push(`${l.date}: no tithi named in "${l.text}" — titled "Break fast"`);
      if (!start && !end) warnings.push(`${l.date}: no break-fast time found in "${l.text}"`);
      entries.push({ date: l.date, title, category, paranaStart: start ?? null, paranaEnd: end ?? null, source: l.text });
    } else {
      entries.push({ date: l.date, title: l.text, category, source: l.text });
    }
  }
  for (const t of unclassified) errors.push(`Unclassified title: "${t}" — add a rule in categories.mjs`);

  // 3. Same title on consecutive days (e.g. "Kartik Masa" every day) ->
  //    one "… begins" and one "… ends" entry.
  const byTitle = new Map();
  for (const e of entries) {
    if (e.category === "breakfast") continue;
    const k = e.title.toLowerCase();
    if (!byTitle.has(k)) byTitle.set(k, []);
    byTitle.get(k).push(e);
  }
  const removed = new Set();
  const periodEntries = [];
  for (const list of byTitle.values()) {
    list.sort((a, b) => a.date.localeCompare(b.date));
    let runStart = 0;
    for (let i = 1; i <= list.length; i++) {
      const continues = i < list.length && list[i].date === addDays(list[i - 1].date, 1);
      if (continues) continue;
      const run = list.slice(runStart, i);
      runStart = i;
      if (run.length < periodMinDays) continue;
      const name = cleanTitle(run[0].title.replace(/\b(begins|ends|continues)\b/gi, ""));
      const first = run[0].date;
      const last = run[run.length - 1].date;
      const startsAtYearStart = first === `${year}-01-01`;
      const endsAtYearEnd = last === `${year}-12-31`;
      const periodId = `${slug(name)}-${startsAtYearStart ? year - 1 : year}`;
      run.forEach((e) => removed.add(e));
      if (!startsAtYearStart) periodEntries.push({ date: first, title: `${name} begins`, category: "other", periodId });
      if (!endsAtYearEnd) periodEntries.push({ date: last, title: `${name} ends`, category: "other", periodId });
      if (startsAtYearStart || endsAtYearEnd) {
        warnings.push(`"${name}" runs past the year edge (${first} … ${last}); check its begins/ends entry in the neighbouring year`);
      }
      notes.push(`Collapsed ${run.length} daily "${run[0].title}" entries into a period ${first} … ${last}`);
    }
  }
  let events = entries.filter((e) => !removed.has(e)).concat(periodEntries);

  // 4. Exact duplicates (same date and title).
  const seen = new Map();
  events = events.filter((e) => {
    const k = `${e.date}|${e.title.toLowerCase()}`;
    if (seen.has(k)) {
      notes.push(`Dropped duplicate "${e.title}" on ${e.date}`);
      return false;
    }
    seen.set(k, e);
    return true;
  });

  // 5. Order, sortOrder, ids.
  events.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      CATEGORY_RANK[a.category] - CATEGORY_RANK[b.category] ||
      a.title.localeCompare(b.title),
  );
  const perDay = new Map();
  const ids = new Set();
  const out = events.map((e) => {
    const k = `${e.date}|${e.category}`;
    const n = perDay.get(k) ?? 0;
    perDay.set(k, n + 1);
    let id = `${e.date}-${slug(e.title)}`;
    for (let i = 2; ids.has(id); i++) id = `${e.date}-${slug(e.title)}-${i}`;
    ids.add(id);
    const ev = { id, date: e.date, title: e.title, category: e.category, sortOrder: CATEGORY_RANK[e.category] + n };
    if (e.category === "breakfast") {
      ev.paranaStart = e.paranaStart;
      ev.paranaEnd = e.paranaEnd;
    }
    if (e.periodId) ev.periodId = e.periodId;
    return ev;
  });

  errors.push(...validateYear(out, year));
  return { events: out, errors, warnings, notes };
}

// ---------------------------------------------------------------------------
// Validation (also run on the bundled file with --check)
// ---------------------------------------------------------------------------

export function validateYear(events, year) {
  const errors = [];
  const ids = new Set();
  const keys = new Set();
  for (const e of events) {
    const where = `${e.date ?? "?"} "${e.title ?? ""}"`;
    if (typeof e.id !== "string" || !e.id) errors.push(`${where}: missing id`);
    else if (ids.has(e.id)) errors.push(`${where}: duplicate id ${e.id}`);
    ids.add(e.id);

    if (typeof e.date !== "string" || !DATE_RE.test(e.date) || !isRealDate(e.date)) errors.push(`${where}: invalid date`);
    else if (!e.date.startsWith(`${year}-`)) errors.push(`${where}: date is not in ${year}`);

    if (typeof e.title !== "string" || !e.title) errors.push(`${where}: empty title`);
    else if (e.title !== cleanTitle(e.title)) errors.push(`${where}: title has stray spaces or dashes`);

    if (!CATEGORIES.includes(e.category)) errors.push(`${where}: category "${e.category}" is not one of ${CATEGORIES.join(", ")}`);
    if (!Number.isInteger(e.sortOrder)) errors.push(`${where}: sortOrder must be an integer`);

    for (const f of ["paranaStart", "paranaEnd"]) {
      if (e[f] != null && !TIME_RE.test(e[f])) errors.push(`${where}: ${f} "${e[f]}" is not HH:MM`);
    }
    if (e.paranaStart && e.paranaEnd && e.paranaStart >= e.paranaEnd) errors.push(`${where}: break fast starts after it ends`);
    if (e.category !== "breakfast" && (e.paranaStart || e.paranaEnd)) errors.push(`${where}: break-fast time on a non-break-fast entry`);

    const k = `${e.date}|${String(e.title).toLowerCase()}`;
    if (keys.has(k)) errors.push(`${where}: duplicate entry`);
    keys.add(k);
  }
  return errors;
}

/** Period checks across all years: each periodId has one begins and one ends, in order. */
export function validatePeriods(allEvents) {
  const problems = [];
  const byId = new Map();
  for (const e of allEvents) {
    if (!e.periodId) continue;
    if (!byId.has(e.periodId)) byId.set(e.periodId, []);
    byId.get(e.periodId).push(e);
  }
  for (const [id, list] of byId) {
    const begins = list.filter((e) => /\bbegins$/.test(e.title));
    const ends = list.filter((e) => /\bends$/.test(e.title));
    if (begins.length !== 1 || ends.length !== 1) problems.push(`Period ${id}: ${begins.length} "begins" and ${ends.length} "ends" entries (want 1 and 1)`);
    else if (begins[0].date > ends[0].date) problems.push(`Period ${id}: ends before it begins`);
  }
  return problems;
}

function isRealDate(s) {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// ---------------------------------------------------------------------------
// SQL for Supabase
// ---------------------------------------------------------------------------

const q = (v) => (v == null ? "null" : `'${String(v).replace(/'/g, "''")}'`);

/** Replaces one year's rows in vaishnava_events, in one transaction. */
export function toSql(events, year) {
  const values = events
    .map(
      (e) =>
        `  (${q(e.id)}, ${q(e.date)}, ${q(e.title)}, ${q(e.category)}, ${q(e.paranaStart)}, ${q(e.paranaEnd)}, ${q(e.periodId)}, ${e.sortOrder})`,
    )
    .join(",\n");
  return `-- Vaishnava calendar ${year}, Kharagpur (IST). Generated by scripts/vaishnava-calendar/import-gcal.mjs.
-- Run in the Supabase SQL editor. Replaces every ${year} row.
begin;
delete from vaishnava_events where date between '${year}-01-01' and '${year}-12-31';
${
  events.length
    ? `insert into vaishnava_events (id, date, title, category, parana_start, parana_end, period_id, sort_order) values\n${values};`
    : "-- (no events)"
}
commit;
`;
}
