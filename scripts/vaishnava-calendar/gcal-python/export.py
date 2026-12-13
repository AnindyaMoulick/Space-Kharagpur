"""Kharagpur Vaishnava calendar -> CSV per year for import-gcal.mjs.

Festivals, appearance/disappearance days, Caturmasya, Bhisma Pancaka, masa
periods: gaurabda (Python port of GCal) for Kharagpur.
Ekadasi dates and parana windows: drik_ekadasi.txt (drikpanchang ISKCON list
for Kharagpur), because the port mis-handles some Mahadvadasi cases.
Sankranti: computed with the port's GetNextSankranti (its own sankranti
listing is broken), noon-to-noon rule as in GCal.
"""
import csv, sys, os, datetime as dt
import gaurabda as gcal
from gaurabda import GCStrings, GCSankranti
from gaurabda.GCGregorianDate import GCGregorianDate

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]
YEARS = list(range(2026, 2031))
LOC = gcal.GCLocation(data={'latitude': 22.3397, 'longitude': 87.325, 'tzname': '+5:30 Asia/Calcutta', 'name': 'Kharagpur, India'})
gcal.SetFastingSchema(0)

start = dt.date(YEARS[0] - 1, 12, 1)
end = dt.date(YEARS[-1] + 1, 1, 31)
tc = gcal.TCalendar()
tc.CalculateCalendar(LOC, GCGregorianDate(year=start.year, month=start.month, day=start.day), (end - start).days + 1)
days = {}
for k in range(tc.m_vcCount):
    d = tc.GetDay(k)
    days[dt.date(d.date.year, d.date.month, d.date.day)] = d

rows = []  # (date, title, category, ps, pe)
port_ekadasi = {}

# 1. Port events, minus Ekadasi/parana (17), ksaya tithi (7), Bengal-only holidays (27).
OTHER_WORDS = ('vrata', 'begins', 'ends', 'masa', 'month', 'fast')
for date, d in sorted(days.items()):
    for e in d.dayEvents:
        disp, text = e.get('disp'), e.get('text', '')
        if disp == 17:
            if text.startswith('Fasting for'):
                port_ekadasi[date] = text
            continue
        if disp in (7, 27):
            continue
        text = text.replace('[PURNIMA SYSTEM]', '').replace(', (Kali Puja)', '').replace(' -- ', ' – ').strip()
        cat = ''
        low = text.lower()
        if disp in (22, 23) and not text.startswith('('):
            cat = 'other' if any(w in low for w in OTHER_WORDS) else 'festival'
        if disp == 26 and 'appearance' not in low and 'disappearance' not in low:
            cat = 'other'
        rows.append((date, text, cat, '', ''))
    # Masa periods, one line per day; the importer folds them into begins/ends.
    if d.astrodata.nMasa == 6:
        rows.append((date, 'Kartik (Damodara) Masa', 'other', '', ''))
    if d.astrodata.nMasa == 12:
        rows.append((date, 'Purusottama (Adhika) Masa', 'other', '', ''))

# 2. Sankranti, noon-to-noon.
sd = GCGregorianDate(year=start.year, month=start.month, day=start.day)
sd.tzone = 5.5
while True:
    nd, zodiac = GCSankranti.GetNextSankranti(sd)
    date = dt.date(nd.year, nd.month, nd.day)
    if date > end:
        break
    if date in days and nd.shour > days[date].astrodata.sun.noon.GetDayTime():
        date += dt.timedelta(days=1)
    rows.append((date, f'{GCStrings.GetSankrantiName(zodiac)} Sankranti', 'other', '', ''))
    sd = GCGregorianDate(date=nd)
    sd.NextDay(); sd.NextDay()

# 3. Ekadasi + parana from the Drik list.
NAMES = {'Shat Tila': 'Sat-tila', 'Papamochani': 'Papamocani', 'Pashankusha': 'Pasankusa', 'Mokshada': 'Moksada',
         'Parshva': 'Parsva', 'Pavitropana': 'Pavitraropana'}
MHD = {'Paksha Vardhini': 'Paksa vardhini', 'Trisparsha': 'Trisprsa', 'Vyanjuli': 'Vyanjuli', 'Unmilani': 'Unmilani', 'Vijaya': 'Vijaya'}
diffs = []
drik_dates = set()
for line in open(os.path.join(HERE, 'drik_ekadasi.txt'), encoding='utf-8'):
    if not line.strip() or line.startswith('#'):
        continue
    name, fast, ps, pe, also = [x.strip() for x in line.rstrip('\n').split('|')]
    fast = dt.date.fromisoformat(fast)
    drik_dates.add(fast)
    title = f'{NAMES.get(name, name)} Ekadasi'
    if also:
        title += f' ({MHD[also]} Mahadvadasi)'
    rows.append((fast, title, 'ekadasi', '', ''))
    parana = fast + dt.timedelta(days=1)
    tithi = GCStrings.GetTithiName(days[parana].astrodata.nTithi)
    rows.append((parana, f'{tithi} – Break fast', 'breakfast', ps, pe))
for date in sorted(set(port_ekadasi) - drik_dates):
    if YEARS[0] <= date.year <= YEARS[-1]:
        diffs.append(f'port only {date} {port_ekadasi[date]}')
for date in sorted(drik_dates - set(port_ekadasi)):
    diffs.append(f'drik only {date}')

os.makedirs(OUT, exist_ok=True)
for y in YEARS:
    with open(os.path.join(OUT, f'kharagpur-{y}.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['date', 'title', 'category', 'paranaStart', 'paranaEnd'])
        for r in rows:
            if r[0].year == y:
                w.writerow([r[0].isoformat(), *r[1:]])
print('\n'.join(diffs))
