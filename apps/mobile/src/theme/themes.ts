/**
 * "Theme of the App": every theme is one entry in THEMES. Adding a seventh
 * theme means adding one more entry here; the Settings list, the provider
 * and every themed screen pick it up on their own.
 *
 * Contrast (WCAG AA, 4.5:1 for normal text) was checked for each text and
 * background pair. Changes from the reference colours:
 *  - Header and section-header text is dark (#1A1A1A) on every theme.
 *    White on these headers fails (1.6:1 to 3.5:1); dark text passes
 *    (4.9:1 to 13.6:1).
 *  - On the light themes the header colour is too pale to use as text or as
 *    a switch/link colour on the background, so each light theme has a
 *    deeper "accent" of the same hue for links, switches, radios and
 *    buttons (5.4:1 to 5.8:1 on its background, with white button text).
 *  - On the dark themes the header colour itself is the accent (6.8:1 and
 *    9.8:1 on #22252B), with dark text on accent buttons.
 */
export type ThemeId = "nitai" | "nimai" | "caitanya" | "radharani" | "krishna" | "radha-shyamsundar";

export type AppTheme = {
  id: ThemeId;
  name: string;
  dark: boolean;
  /** Top bars (screen headers, the home header). */
  header: string;
  headerText: string;
  /** Coloured section header bars (Settings, list groups). */
  section: string;
  sectionText: string;
  /** Screen canvas. */
  background: string;
  /** Cards, inputs, sheets. */
  surface: string;
  /** Quiet fills on a surface: placeholders, pressed chips. */
  surfaceMuted: string;
  text: string;
  textSecondary: string;
  divider: string;
  /** Radio buttons, switches, links, active chips. */
  accent: string;
  /** Soft tint behind an accent glyph. */
  accentSoft: string;
  /** Primary buttons. */
  button: string;
  buttonText: string;
  danger: string;
  /** Status bar icon colour: "dark" icons on light headers. */
  statusBar: "light" | "dark";
  /** Category tags on the Vaishnava calendar (Events screen). */
  eventTags: EventTagColors;
};

export type EventTagKey = "festival" | "appearance" | "disappearance" | "ekadasi" | "breakfast" | "other";
/** `bg` is the chip fill, `fg` its text and icon. */
export type EventTagColors = Record<EventTagKey, { bg: string; fg: string }>;

/**
 * Tag colours are fixed hues (Ekadasi is always green, a festival always
 * red) so they mean the same thing on every theme; only the light/dark
 * pair changes. Each fg passes 4.5:1 on its own bg.
 */
const LIGHT_EVENT_TAGS: EventTagColors = {
  festival: { bg: "#FBE1DE", fg: "#A3261A" },
  appearance: { bg: "#FFE5C7", fg: "#8A4300" },
  disappearance: { bg: "#ECE6F2", fg: "#5A486E" },
  ekadasi: { bg: "#DDF2E3", fg: "#1B6533" },
  breakfast: { bg: "#DFEBFB", fg: "#1D4E8F" },
  other: { bg: "#ECECEC", fg: "#4A4A4A" },
};

const DARK_EVENT_TAGS: EventTagColors = {
  festival: { bg: "#4A2422", fg: "#F7ADA4" },
  appearance: { bg: "#4A3418", fg: "#FFC680" },
  disappearance: { bg: "#3A3346", fg: "#CDBDE2" },
  ekadasi: { bg: "#1F3B2A", fg: "#93DBAB" },
  breakfast: { bg: "#1E3350", fg: "#A2C8F6" },
  other: { bg: "#3A3F48", fg: "#D3D7DD" },
};

const DARK_TEXT = "#1A1A1A";

const light = {
  dark: false,
  headerText: DARK_TEXT,
  sectionText: DARK_TEXT,
  text: DARK_TEXT,
  textSecondary: "#4A4A4A",
  danger: "#B5341F",
  buttonText: "#FFFFFF",
  statusBar: "dark",
  eventTags: LIGHT_EVENT_TAGS,
} as const;

const dark = {
  dark: true,
  headerText: DARK_TEXT,
  sectionText: DARK_TEXT,
  background: "#22252B",
  surface: "#2A2E35",
  surfaceMuted: "#323741",
  text: "#FFFFFF",
  textSecondary: "#B8BCC4",
  divider: "#3A3F48",
  danger: "#FF8A7A",
  buttonText: DARK_TEXT,
  // The headers stay bright on the dark themes, so their icons stay dark.
  statusBar: "dark",
  eventTags: DARK_EVENT_TAGS,
} as const;

export const THEMES: readonly AppTheme[] = [
  {
    ...light,
    id: "nitai",
    name: "Nitai / Balarama",
    header: "#3D84FF",
    section: "#00CCFF",
    background: "#FFFFFF",
    surface: "#FFFFFF",
    surfaceMuted: "#F2F6FC",
    divider: "#E2E5EA",
    accent: "#1F5FD1",
    accentSoft: "#E3EDFF",
    button: "#1F5FD1",
  },
  {
    ...light,
    id: "nimai",
    name: "Nimai",
    header: "#F5CB1A",
    section: "#FFE34D",
    background: "#FCEFAA",
    surface: "#FFFBEA",
    surfaceMuted: "#F7E7A0",
    divider: "#E8D786",
    accent: "#7A5800",
    accentSoft: "#F5E08A",
    button: "#7A5800",
  },
  {
    ...light,
    id: "caitanya",
    name: "Caitanya Mahaprabhu",
    header: "#FF9933",
    section: "#FFA500",
    background: "#FCEFAA",
    surface: "#FFFBEA",
    surfaceMuted: "#F9E2A6",
    divider: "#EBD48C",
    accent: "#9C4400",
    accentSoft: "#FFE0BD",
    button: "#9C4400",
  },
  {
    ...light,
    id: "radharani",
    name: "Radharani",
    header: "#6CB0FF",
    section: "#87CEEB",
    background: "#FCEFAA",
    surface: "#FFFBEA",
    surfaceMuted: "#EEE9C8",
    divider: "#E3D9A6",
    accent: "#1F5FB0",
    accentSoft: "#DCEBFF",
    button: "#1F5FB0",
  },
  {
    ...dark,
    id: "krishna",
    name: "Krishna",
    header: "#F5CB1A",
    section: "#FFE34D",
    accent: "#F5CB1A",
    accentSoft: "#4A4224",
    button: "#F5CB1A",
  },
  {
    ...dark,
    id: "radha-shyamsundar",
    name: "Radha Shyamsundar",
    header: "#6CB0FF",
    section: "#87CEEB",
    accent: "#6CB0FF",
    accentSoft: "#2B3D55",
    button: "#6CB0FF",
  },
];

export const DEFAULT_THEME_ID: ThemeId = "nitai";

export function getTheme(id: string | null | undefined): AppTheme {
  return THEMES.find((t) => t.id === id) ?? (THEMES[0] as AppTheme);
}
