// Category rules for the GCal importer. Edit this file — not the importer —
// when a title is classified wrongly or the import stops with
// "Unclassified titles".
//
// Rules are tried top to bottom against the cleaned title; the first match
// wins. Keep the order: break fast must come first (a parana line mentions
// the Ekadasi it ends), and the explicit festival names come before the
// generic "appearance" rule (so "Gita Jayanti" is a festival, not an
// appearance day).

export const CATEGORIES = ["festival", "appearance", "disappearance", "ekadasi", "breakfast", "other"];

/** Base sortOrder per category: festival / appearance first … other last. */
export const CATEGORY_RANK = {
  festival: 10,
  appearance: 20,
  disappearance: 30,
  ekadasi: 40,
  breakfast: 50,
  other: 60,
};

export const RULES = [
  // Parana — whatever tithi it falls on.
  { category: "breakfast", test: /\bbreak\s*fast\b|\bp[aā]ra[nṇ]a\b/i },

  // Named festivals that would otherwise match a later, more generic rule.
  { category: "festival", test: /g[iī]t[aā]\s+jayant[iī]|ratha\s*y[aā]tr[aā]|sn[aā]na\s*y[aā]tr[aā]|govardhana\s+p[uū]j[aā]/i },

  { category: "disappearance", test: /disappearance|tirobh[aā]va/i },
  { category: "appearance", test: /appearance|[aā]virbh[aā]va|\bjayant[iī]\b/i },

  // Ekadasi fasts, including a Mahadvadasi observed in place of Ekadasi.
  { category: "ekadasi", test: /ek[aā]da[sś][iī]|mah[aā]\s*-?\s*dv[aā]da[sś][iī]/i },

  // Sankranti, Caturmasya, month periods, vratas, Bhisma Pancaka, fasts.
  {
    category: "other",
    test: /sa[nmṁ]kr[aā]nti|c[aā]turm[aā]sya|\bm[aā]sa\b|\bmonth\b|vrata|pa[nñ]caka|\bfirst day of\b|\blast day of\b|\bbegins\b|\bends\b|\bfast(ing)?\b/i,
  },

  // Everything else that is a celebration.
  {
    category: "festival",
    test: /p[uū]r[nṇ]im[aā]|y[aā]tr[aā]|p[uū]j[aā]|utsava|mahotsava|festival|d[iī]p[aā]val[iī]|diwali|janm[aā][sṣ][tṭ]am[iī]|navam[iī]|caturda[sś][iī]|r[aā]sa\b|l[iī]l[aā]|ceremony|abhi[sṣ]eka|jhulana|dola|candana|vijaya|da[sś]ahar[aā]|annak[uū][tṭ]a|kirtana/i,
  },
];

/**
 * Lines GCal prints that are not calendar events: astronomy, and a bare
 * tithi/paksa line for days with nothing on them. These are dropped.
 */
export const NOISE = [
  /^(sunrise|sunset|moonrise|moonset|noon|arunodaya|tithi|naks?atra|nakshatra|yoga|paksa|paksha|masa|gaurabda)\b\s*[:\-–]/i,
  /^\s*\d{1,2}[:.]\d{2}(\s*(am|pm))?\s*$/i,
  /^(pratipat|dvitiya|tr[tṛ]iya|caturthi|pa[nñ]cami|sa?s[tṭ]h?i|saptami|a[sṣ][tṭ]ami|navami|da[sś]ami|ek[aā]da[sś]i|dv[aā]da[sś]i|trayoda[sś]i|caturda[sś]i|am[aā]v[aā]sy[aā]|p[uū]r[nṇ]im[aā])\s*[(,\-–]?\s*((gaura|k[rṛ][sṣ][nṇ]a|krishna|[sś]ukla|shukla)\s*(paks?h?a)?)?\s*\)?\s*$/i,
];

/** Tithi names, used to keep the tithi in a break-fast title. */
export const TITHIS = [
  ["Pratipat", /pratipat/i],
  ["Dvitiya", /dvit[iī]y[aā]/i],
  ["Trtiya", /t[rṛ]t[iī]y[aā]/i],
  ["Caturthi", /caturth[iī]/i],
  ["Pancami", /pa[nñ]cam[iī]/i],
  ["Sasti", /[sṣ]a[sṣ][tṭ]h?[iī]/i],
  ["Saptami", /saptam[iī]/i],
  ["Astami", /a[sṣ][tṭ]am[iī]/i],
  ["Navami", /navam[iī]/i],
  ["Dasami", /da[sś]am[iī]/i],
  ["Ekadasi", /ek[aā]da[sś][iī]/i],
  ["Dvadasi", /dv[aā]da[sś][iī]/i],
  ["Trayodasi", /trayoda[sś][iī]/i],
  ["Caturdasi", /caturda[sś][iī]/i],
  ["Amavasya", /am[aā]v[aā]sy[aā]/i],
  ["Purnima", /p[uū]r[nṇ]im[aā]/i],
];
