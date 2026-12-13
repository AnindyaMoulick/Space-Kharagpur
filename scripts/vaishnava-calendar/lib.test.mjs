// node --test scripts/vaishnava-calendar/lib.test.mjs
//
// Every date below is made up for the test; none is a real calendar date.

import { test } from "node:test";
import assert from "node:assert/strict";
import { buildYear, cleanTitle, icsDate, parseCsv, parseIcs, parseParana, toSql, validatePeriods, validateYear } from "./lib.mjs";

const day = (n) => `2099-10-${String(n).padStart(2, "0")}`;

test("month-long period repeated daily becomes one begins and one ends entry", () => {
  const raw = [4, 5, 6, 7, 8].map((d) => ({ date: day(d), text: "Kartik Masa" }));
  const { events, errors } = buildYear(raw, 2099);
  assert.deepEqual(errors, []);
  assert.deepEqual(
    events.map((e) => [e.date, e.title, e.category, e.periodId]),
    [
      [day(4), "Kartik Masa begins", "other", "kartik-masa-2099"],
      [day(8), "Kartik Masa ends", "other", "kartik-masa-2099"],
    ],
  );
});

test("parana on Trayodasi is Break fast, keeps the tithi, 24-hour times", () => {
  const { events, errors } = buildYear([{ date: day(1), text: "Trayodasi - Break fast 7:12 - 10:53" }], 2099);
  assert.deepEqual(errors, []);
  assert.equal(events[0].category, "breakfast");
  assert.equal(events[0].title, "Trayodasi – Break fast");
  assert.equal(events[0].paranaStart, "07:12");
  assert.equal(events[0].paranaEnd, "10:53");
});

test("parana with only one time", () => {
  assert.deepEqual(parseParana("Break fast after 06:40"), { start: "06:40", end: null, tithi: null });
  assert.deepEqual(parseParana("Dvadasi: Break fast before 9:58 am"), { start: null, end: "09:58", tithi: "Dvadasi" });
  assert.equal(parseParana("Break fast 1:05 pm - 2:10 PM").start, "13:05");
});

test("titles lose trailing dashes and extra spaces but keep full text", () => {
  assert.equal(cleanTitle("Trisprsa MahaDvadasi -"), "Trisprsa MahaDvadasi");
  assert.equal(cleanTitle("  Sri  Advaita Acarya - Appearance  "), "Sri Advaita Acarya – Appearance");
  const { events } = buildYear([{ date: day(2), text: "Trisprsa MahaDvadasi -" }], 2099);
  assert.equal(events[0].category, "ekadasi");
});

test("categories", () => {
  const raw = [
    { date: day(1), text: "Utpanna Ekadasi" },
    { date: day(2), text: "Srila Prabhupada - Disappearance" },
    { date: day(3), text: "Sri Advaita Acarya - Appearance" },
    { date: day(3), text: "(Fast till noon)" },
    { date: day(4), text: "Gita Jayanti" },
    { date: day(5), text: "Dhanus Sankranti" },
    { date: day(6), text: "Sunrise: 05:51" },
    { date: day(7), text: "Ratha Yatra" },
  ];
  const { events, errors } = buildYear(raw, 2099);
  assert.deepEqual(errors, []);
  assert.deepEqual(
    events.map((e) => [e.title, e.category]),
    [
      ["Utpanna Ekadasi", "ekadasi"],
      ["Srila Prabhupada – Disappearance", "disappearance"],
      ["Sri Advaita Acarya – Appearance (Fast till noon)", "appearance"],
      ["Gita Jayanti", "festival"],
      ["Dhanus Sankranti", "other"],
      ["Ratha Yatra", "festival"],
    ],
  );
});

test("unknown title stops the import", () => {
  const { errors } = buildYear([{ date: day(1), text: "Something new" }], 2099);
  assert.match(errors[0], /Unclassified title: "Something new"/);
});

test("within a day: festival/appearance, then ekadasi, break fast, other", () => {
  const raw = [
    { date: day(1), text: "Dhanus Sankranti" },
    { date: day(1), text: "Dvadasi - Break fast 06:00 - 09:00" },
    { date: day(1), text: "Sri X - Appearance" },
  ];
  const { events } = buildYear(raw, 2099);
  assert.deepEqual(events.map((e) => e.category), ["appearance", "breakfast", "other"]);
  assert.ok(events[0].sortOrder < events[1].sortOrder && events[1].sortOrder < events[2].sortOrder);
});

test("ics: unfolding, escapes, UTC times shifted to IST", () => {
  assert.equal(icsDate("DTSTART;VALUE=DATE", "20991010"), "2099-10-10");
  // 19:00 UTC on the 9th is 00:30 IST on the 10th.
  assert.equal(icsDate("DTSTART", "20991009T190000Z"), "2099-10-10");
  const ics = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "DTSTART;VALUE=DATE:20991010",
    "SUMMARY:Utpanna Ekadasi\\nSri X - Appear",
    " ance",
    "DESCRIPTION:Tithi: Ekadasi\\nBreak fast 06:15 - 09:58",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  assert.deepEqual(parseIcs(ics), [
    { date: "2099-10-10", text: "Utpanna Ekadasi" },
    { date: "2099-10-10", text: "Sri X - Appearance" },
    { date: "2099-10-10", text: "Break fast 06:15 - 09:58" },
  ]);
});

test("csv", () => {
  const rows = parseCsv('date,title,paranaStart,paranaEnd\n2099-10-11,"Dvadasi - Break fast",06:15,09:58\n12/10/2099,Utpanna Ekadasi,,\n');
  assert.deepEqual(rows, [
    { date: "2099-10-11", text: "Dvadasi - Break fast", category: undefined, paranaStart: "06:15", paranaEnd: "09:58" },
    { date: "2099-10-12", text: "Utpanna Ekadasi", category: undefined, paranaStart: undefined, paranaEnd: undefined },
  ]);
  const { events } = buildYear(rows, 2099);
  assert.equal(events.find((e) => e.category === "breakfast").paranaEnd, "09:58");
});

test("csv category column overrides the rules; -- becomes a dash", () => {
  const rows = parseCsv("date,title,category\n2099-10-11,Odana sasthi,festival\n2099-10-12,Sri X -- Disappearance,\n2099-10-13,Y,bogus\n");
  const { events, errors } = buildYear(rows, 2099);
  assert.deepEqual(events.map((e) => [e.title, e.category]), [["Odana sasthi", "festival"], ["Sri X – Disappearance", "disappearance"]]);
  assert.match(errors[0], /category "bogus"/);
});

test("validation", () => {
  const ok = { id: "a", date: "2099-02-28", title: "T", category: "festival", sortOrder: 10 };
  assert.deepEqual(validateYear([ok], 2099), []);
  const errs = validateYear(
    [
      ok,
      { ...ok },
      { ...ok, id: "b", date: "2099-02-30" },
      { ...ok, id: "c", title: "Bad -" },
      { ...ok, id: "d", category: undefined },
      { ...ok, id: "e", category: "breakfast", paranaStart: "10:00", paranaEnd: "09:00" },
    ],
    2099,
  );
  for (const re of [/duplicate id/, /invalid date/, /stray spaces/, /category "undefined"/, /starts after it ends/]) {
    assert.ok(errs.some((e) => re.test(e)), `expected ${re}`);
  }
  assert.equal(validatePeriods([{ periodId: "p", title: "X begins", date: day(1) }]).length, 1);
});

test("sql escapes quotes and replaces the year", () => {
  const sql = toSql([{ id: "x", date: day(1), title: "Sri X's day", category: "festival", sortOrder: 10 }], 2099);
  assert.match(sql, /delete from vaishnava_events where date between '2099-01-01' and '2099-12-31'/);
  assert.match(sql, /'Sri X''s day'/);
});
