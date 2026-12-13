# Vaishnava calendar ("Events")

The **Events** tile on the home screen opens the Vaishnava calendar for
Kharagpur: festivals, Ekadasis, break-fast (parana) times, appearance and
disappearance days, Caturmasya, month periods and Sankrantis.

No calendar dates are typed into the app. Every date comes from ISKCON's
**GCal (Gaurabda Calendar)**, generated for Kharagpur and imported with the
script described below. Until a year is imported, the screen says
"Calendar for {year} will be added soon."

## Where the data lives

| Place | What it is |
| --- | --- |
| `vaishnava_events` table (Supabase) | Live data. The app checks it in the background each time the screen opens (at most every 6 hours) and caches it on the phone. |
| `apps/mobile/src/data/vaishnava-calendar/kharagpur.json` | Bundled offline copy, written by the import script. Shown at once, and used when the phone is offline or the table has no rows for that year. |
| `apps/mobile/src/data/vaishnava-calendar/sample.json` | **SAMPLE** placeholder entries (titles start with "SAMPLE"), not real dates. Loaded only in development builds, only for a year with no real data, and the screen shows a red "SAMPLE data" notice while it's in use. Release builds never load it. |

For a year, the table wins if it has any rows. Otherwise the bundled copy is used.
That means you can add or correct a year **without a new app release**: run
the generated SQL in Supabase. Commit the JSON as well, so the next release has
the year offline too.

## Data format

One entry per event. A day with three events has three entries.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | text | `<date>-<slug of title>`, e.g. `2027-01-14-utpanna-ekadasi`. Stable, so a re-import replaces the entry instead of adding a second copy. |
| `date` | `YYYY-MM-DD` | IST calendar date. |
| `title` | text | Cleaned: no leading or trailing dashes, no double spaces, ` - ` becomes ` – `. Never shortened. |
| `category` | one of `festival`, `appearance`, `disappearance`, `ekadasi`, `breakfast`, `other` | Exactly one per entry; nothing is left without a category. |
| `paranaStart`, `paranaEnd` | `HH:MM` 24-hour IST, optional | Only on `breakfast` entries. Shown as "Break fast 07:12 – 10:53". |
| `periodId` | text, optional | Shared by the "… begins" and "… ends" entries of a month-long period, such as Kartik Masa. |
| `sortOrder` | integer | Lowest first within a day: festival 10+, appearance 20+, disappearance 30+, Ekadasi 40+, break fast 50+, other 60+. The first entry is the one a collapsed card shows. |

In the database the same fields are `snake_case` (`parana_start`, `period_id`,
`sort_order`). See `supabase/migrations/2026-12-13-vaishnava-calendar.sql`.

Tag colours: Ekadasi green, break fast blue, festival red, appearance saffron,
disappearance muted purple, other grey. They are theme tokens
(`eventTags` in `apps/mobile/src/theme/themes.ts`), with a light and a dark set.

## What the import script fixes

- **Month periods repeated every day.** If the same title appears on 3 or more
  days in a row (for example "Kartik Masa" every day from Oct 4), it becomes
  one "Kartik Masa begins" entry on the first day and one "Kartik Masa ends"
  entry on the last, both tagged Other.
- **Break fast on the wrong tithi.** Any parana line is tagged Break fast,
  whatever tithi it falls on. The title keeps the tithi GCal names
  ("Trayodasi – Break fast"). If GCal names no tithi, the title is just
  "Break fast" and the report warns. The script never assumes Dvadasi.
- **Trailing dashes and cut-off titles** ("Trisprsa MahaDvadasi -") are cleaned
  and the full text is kept.
- **Times** become 24-hour `HH:MM` ("7:12 AM" becomes "07:12"). A parana with only
  one time is stored as "after …" or "before …".
- **UTC times in .ics files** are converted to the IST date, so an event
  doesn't land on the previous day.
- **Astronomy lines and bare tithi lines** (sunrise, moonrise, a tithi-only
  line) are dropped. A line like "(Fast till noon)" is added to the event before
  it on the same day.

The import stops and writes nothing if anything fails validation: an
invalid or out-of-year date, a duplicate, an empty or uncleaned title, a
missing or unknown category, a bad time, a break fast that ends before it
starts, or **a title that matches no category rule**. Category rules are
in `scripts/vaishnava-calendar/categories.mjs`. Add a rule there and run the
import again.

## How 2026–2030 were generated

`scripts/vaishnava-calendar/gcal-python/export.py` writes one CSV per year:

- **Festivals, appearance and disappearance days, Caturmasya, Bhisma Pancaka,
  Kartik (Damodara) and Purusottama masa** come from
  [`gaurabda`](https://pypi.org/project/gaurabda/) 0.8.4, a Python port of
  GCal's calculations, run for Kharagpur (22.3397° N, 87.325° E, +5:30).
  Bengal-only holidays (Durga Puja and similar) and ksaya-tithi notes are left
  out.
- **Ekadasi dates and break-fast windows** come from `drik_ekadasi.txt`, the
  ISKCON Ekadasi list Drik Panchang publishes for Kharagpur. Drik follows GCal's
  Ekadasi rules. The port agreed with it on 115 of 123 Ekadasis, within 1–2
  minutes. The 8 that differ are cases the port gets wrong (Mahadvadasi days
  and a missing fasting entry).
- **Sankrantis** are calculated with the port's sun-position function, using
  GCal's noon-to-noon rule. The port's own Sankranti list is broken.

To regenerate (Python 3, in a virtual environment):

```sh
pip install gaurabda==0.8.4
python scripts/vaishnava-calendar/gcal-python/export.py out/
node scripts/vaishnava-calendar/import-gcal.mjs --year 2031 --in out/kharagpur-2031.csv --dry-run
```

For a new year: add that year's Drik Kharagpur Ekadasi list to
`drik_ekadasi.txt`
(`https://www.drikpanchang.com/iskcon/iskcon-ekadashi-list.html?geoname-id=1266976&year=YYYY&time-format=24hour`),
extend `YEARS` in `export.py`, then import as below.

## Each year: generate and import Kharagpur data

You can do this any time before the year starts. All five years the app shows
(this year plus the next four) can be imported in advance.

### 1. Generate the calendar in GCal

1. Install **GCal (Gaurabda Calendar)**, ISKCON's Vaishnava calendar program
   (Windows desktop app, published by the ISKCON GBC / VNN calendar team).
   Use the newest version you can get.
2. Add the location **Kharagpur, West Bengal, India**:
   - Latitude **22.33° N**, longitude **87.32° E**. Use the temple's exact
     coordinates if you have them, because parana times depend on the
     location.
   - Time zone **+5:30, Asia/Kolkata (India)**, **no daylight saving**.
3. Open the yearly calendar for that location:
   - Start: **1 January {year}**. Length: the whole year (365/366 days). Days
     that spill into the next year are fine, because the script ignores them.
   - In the display options, turn on: festivals, Ekadasi fasting, **break fast
     (parana) times**, appearance and disappearance days, Caturmasya
     (ISKCON follows the Purnima system), Sankranti, and the start of each
     month (masa).
   - Turn off anything astronomical you don't need (sunrise, moon, naksatra,
     yoga). The script drops these anyway.
4. Export or save the calendar as **iCalendar (.ics)**. Name it, for example,
   `Kharagpur-2027.ics`. (Menu names differ between GCal versions. Look for
   Export, Save As or Calendar Output with an iCal/ICS type.)

   **No .ics option?** Export as text or CSV, open it in a spreadsheet, and
   save a CSV with these columns (header row required):

   ```
   date,title,paranaStart,paranaEnd
   2027-01-14,Utpanna Ekadasi,,
   2027-01-15,Dvadasi - Break fast,06:15,09:58
   ```

   `date` can be `YYYY-MM-DD` or `DD-MM-YYYY`. You can also leave the parana
   columns empty and keep the time in the title ("Dvadasi - Break fast
   06:15 - 09:58"). The script reads it from there.

   (The example rows only show the format. They are not real dates.)

### 2. Dry run and check

From the repository root:

```sh
node scripts/vaishnava-calendar/import-gcal.mjs --year 2027 --in path/to/Kharagpur-2027.ics --dry-run
```

This prints a count per category, every note, warning and error, and the full
list of entries. Nothing is written yet.

- **ERROR "Unclassified title"**: add a rule for it in
  `scripts/vaishnava-calendar/categories.mjs`, then run the command again.
- **WARN "no break-fast time"**: GCal may keep parana times in the event
  description. Run the command again with `--use-description`.
- Compare a handful of entries with the GCal screen, especially Ekadasi
  dates and parana times. Check any period that crosses the year
  boundary (the report warns about these).

### 3. Import

```sh
node scripts/vaishnava-calendar/import-gcal.mjs --year 2027 --in path/to/Kharagpur-2027.ics
```

This writes two files:

- `apps/mobile/src/data/vaishnava-calendar/kharagpur.json`, with that year
  replaced
- `supabase/data/vaishnava-calendar-2027.sql`

### 4. Publish

1. Supabase dashboard, then **SQL editor**: paste and run
   `supabase/data/vaishnava-calendar-2027.sql`. It replaces every 2027 row in
   one transaction. Phones pick it up the next time the Events screen
   refreshes. No app release is needed.
2. Commit both files, so the next app build has 2027 offline.
3. Optional: run `node scripts/vaishnava-calendar/import-gcal.mjs --check` to
   check the bundled file across all years. It also confirms that every
   "begins" has an "ends".

### One-time setup

Run `supabase/migrations/2026-12-13-vaishnava-calendar.sql` in the SQL editor
once, before the first import.

### Tests for the script

```sh
node --test scripts/vaishnava-calendar/lib.test.mjs
```

## Test checklist

Use a development build unless a step says otherwise.

**Rolling years**
- [ ] Today (2026): the year chips are exactly 2026, 2027, 2028, 2029, 2030.
- [ ] Set `EXPO_PUBLIC_CALENDAR_TODAY=2027-03-01` in `apps/mobile/.env` and
      restart Metro (`npx expo start -c`). The chips are 2027–2031, and 2027 and March
      are selected. Remove the variable afterwards.
- [ ] `EXPO_PUBLIC_CALENDAR_TODAY=2026-12-31`: opens on December 2026.
- [ ] The phone set to a non-Indian time zone (for example New York, late
      evening on 31 December IST): the year still follows IST.

**Opening**
- [ ] The current year and month are selected, and both chips are fully on screen
      (December is at the far right of the month row and is still not cut off).

**Chip scrolling**
- [ ] Tap a chip partly off the screen edge: it slides fully into view.
- [ ] Tap "All", then "December": the row scrolls each one into view.
- [ ] The first and last chips have 16px of space at the screen edge.

**Cards**
- [ ] A day with one event has no "More" button.
- [ ] A day with 2 events shows "1 More Event". A day with 3 shows "2 More Events".
- [ ] Tap it: the card expands to list every event, and the label becomes "Show Less"
      with the chevron pointing up. Tap again: the card collapses.
- [ ] Within a day: festival or appearance first, then Ekadasi, break fast, other.
- [ ] A break-fast entry shows "Break fast HH:MM – HH:MM" and a blue tag.
- [ ] Long titles wrap and are never cut off.
- [ ] Each category has its own icon and tag colour.
- [ ] "All" shows the whole year grouped under month headings.

**Empty states**
- [ ] A year with no data shows "Calendar for {year} will be added soon."
- [ ] A month with no events (in a year that has data) shows "No events this
      month."
- [ ] The SAMPLE notice appears only while sample data is shown, and never in a
      release build (`eas build --profile preview`).

**Offline and refresh**
- [ ] Open Events online, close the app, turn on airplane mode, reopen: the events
      still show (from the cache or the bundled copy) and there is no error.
- [ ] Fresh install in airplane mode: the bundled years show.
- [ ] Change a title in Supabase and reopen the screen online: the new title appears
      (after the 6-hour freshness window, or after reinstalling).

**Themes** (Settings, then Theme of the App)
- [ ] All four light themes and both dark themes (Krishna, Radha Shyamsundar):
      header, chips, cards, date box, tags and the "More" button are all readable.
      The selected month chip has dark text on the dark themes.

**Layout**
- [ ] On a 360px-wide phone: the cards have 16px side margins, the date box is not
      squeezed, and titles wrap.
- [ ] On a large phone or tablet: nothing stretches oddly.
- [ ] On a notched or punch-hole phone: the back button, title and paisley sit
      below the status bar and clock.
- [ ] Back returns to home. Android back gesture does too.

**Home and existing features**
- [ ] The home strip shows the "Events" 📅 tile after Notices, with the same size and
      label style as the others.
- [ ] For admins, the Forms & Attendance tile is now labelled "Forms" and still
      opens the same screen.
