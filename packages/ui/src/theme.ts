import { Platform } from "react-native";
import { useFonts } from "expo-font";
// One import per weight, never the package index: each family's index.js
// require()s every weight it ships (86 font files, ~17 MB across these six
// families), and Metro bundles every require it sees. Importing the weight
// folders directly bundles only the 15 fonts the app uses.
import { Lora_400Regular } from "@expo-google-fonts/lora/400Regular";
import { Lora_700Bold } from "@expo-google-fonts/lora/700Bold";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_400Regular_Italic } from "@expo-google-fonts/inter/400Regular_Italic";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { CormorantGaramond_400Regular } from "@expo-google-fonts/cormorant-garamond/400Regular";
import { CormorantGaramond_600SemiBold } from "@expo-google-fonts/cormorant-garamond/600SemiBold";
import { BarlowCondensed_700Bold } from "@expo-google-fonts/barlow-condensed/700Bold";
import { Barlow_400Regular } from "@expo-google-fonts/barlow/400Regular";
import { Barlow_500Medium } from "@expo-google-fonts/barlow/500Medium";
import { Barlow_600SemiBold } from "@expo-google-fonts/barlow/600SemiBold";
import { IBMPlexMono_400Regular } from "@expo-google-fonts/ibm-plex-mono/400Regular";
import { IBMPlexMono_500Medium } from "@expo-google-fonts/ibm-plex-mono/500Medium";

/**
 * Palette: warm peach canvas, bronze structure, coral accents.
 *
 * Two rules carry most of the look, and breaking either is what makes a
 * screen stop matching the rest of the app:
 *
 *   1. **Nothing is full-bleed white.** The canvas is peach
 *      (`background`); white belongs to cards, which lift off it.
 *   2. **Body copy is warm brown, not grey** (`textBody`). The only grey in
 *      the app is `textMuted`, reserved for inactive tab labels.
 *
 * The numbered scales below are the older vocabulary the rest of the app
 * already reaches for (`colors.neutral[500]`, `colors.saffron[500]`). They
 * are kept, but re-tuned onto this palette, so existing screens inherit the
 * new language without every call site being rewritten. New code should
 * prefer the named tokens (`colors.primary`, `colors.textBody`, …) — they
 * say what the color is *for*.
 */
export const colors = {
  // ---- Named tokens: prefer these ------------------------------------
  /** The entire app canvas — warm peach cream. */
  background: "#FCE9DA",
  /** Every card. */
  surface: "#FFFFFF",
  /** Icon chips, pill chips, quiet fills sitting on a card. */
  surfaceMuted: "#FDEEE4",
  /** Bronze: section headers, active tab, display text. */
  primary: "#8B5E2F",
  /** Deeper bronze: quick-action circles. */
  primaryDark: "#6B4423",
  /** Coral: social glyphs, calendar icon, verse references. */
  accent: "#E8622C",
  /** Tinted backgrounds sitting behind an accent-colored glyph. */
  accentSoft: "#FBD9C6",
  /** Vermillion — the "Hare Krishna!" greeting, and destructive actions. */
  greeting: "#B5341F",
  /** Card titles. Near-black, and the only near-black in the palette. */
  textPrimary: "#1A1A1A",
  /** Body copy inside cards — warm brown, deliberately not grey. */
  textBody: "#A8622E",
  /** Inactive tab labels. The one genuinely grey token. */
  textMuted: "#9E9E9E",
  /**
   * "See All" links and hairline dividers. Named `goldLink`, not `gold`,
   * because `colors.gold` is already the numbered ramp below and screens
   * across the app index into it.
   */
  goldLink: "#C8952F",

  // ---- Numbered scales: existing call sites --------------------------
  /**
   * Was saffron, now the coral accent ramp — this is what buttons, active
   * chips and links across the app already point at, so re-tuning it here
   * is what carries the new palette into screens nothing else touched.
   */
  saffron: {
    50: "#FDEEE4",
    100: "#FBD9C6",
    200: "#F6BC9C",
    300: "#F19871",
    400: "#ED7C4C",
    500: "#E8622C", // accent
    600: "#C8511F", // accent, pressed/secondary
    700: "#A8421A",
    800: "#7D3113",
    900: "#4F1F0C",
  },
  /** Gold ramp — badges, dividers, quiet ornament. */
  gold: {
    50: "#FBF3E2",
    100: "#F4E4BE",
    200: "#EACF8C",
    300: "#DDB85C",
    400: "#D2A542",
    500: "#C8952F", // gold
    600: "#A87A26",
    700: "#855F1E",
    800: "#5F4415",
    900: "#3A290D",
  },
  /**
   * Not a grey ramp any more — it runs white → peach → bronze → near-black,
   * which is what keeps older screens (`neutral[500]` captions,
   * `neutral[600]` labels, `neutral[200]` borders) reading warm instead of
   * flat grey on the peach canvas.
   */
  neutral: {
    0: "#FFFFFF", // surface
    50: "#FCE9DA", // background
    100: "#FDEEE4", // surfaceMuted
    200: "#F2D7C4", // borders, dividers
    300: "#E0BCA3",
    400: "#C79E82", // placeholder text
    500: "#A8622E", // textBody
    600: "#8B5E2F", // primary
    700: "#6B4423", // primaryDark
    800: "#1A1A1A", // textPrimary
    900: "#111111",
  },
  semantic: {
    success: "#12A150",
    warning: "#F59E0B",
    danger: "#B5341F",
  },
  // Aliases kept for call sites written against the old vocabulary.
  card: "#FFFFFF",
  text: "#1A1A1A",
} as const;

/**
 * The Video section's palette.
 *
 * A separate named group from `colors` rather than new values inside it,
 * because eight other feature areas point at that one — but the values
 * here are the app's own peach/coral language, not a second theme. The
 * Video section sits on the same canvas as the Audio tab beside it and as
 * every other screen.
 *
 * (An earlier draft made this whole section true black. Reverted: the app
 * has one canvas, and a black island inside it read as a different app
 * rather than as a deliberate choice. What survives from that draft is the
 * *typography* — see videoTypography, where the mono/sans split is doing
 * real work — and the player's own chrome, which is drawn over video
 * frames and so has to be light-on-dark. That one is playerColors below.)
 *
 * The rule that governs the accents: **accent marks state that is
 * currently true** (progress, the active chapter, the current timecode, an
 * engaged control); **tally marks something you have not seen**. Keeping
 * those two roles apart is what stops the cards turning into decoration.
 */
export const videoColors = {
  /** Page. The app canvas — warm peach cream, same as everywhere else. */
  bg: colors.background,
  /** Cards, inputs, sheets. */
  surface: colors.surface,
  /** Quiet fills on a card: pressed chips, thumbnail placeholders. */
  surface2: colors.surfaceMuted,
  /** Primary text. */
  ink: colors.textPrimary,
  /** Metadata, timestamps — warm brown, deliberately not grey. */
  inkMute: colors.textBody,
  /** Dividers, and placeholder text inside inputs. */
  inkFaint: colors.neutral[400],
  /** Coral. State that is currently true. */
  accent: colors.accent,
  /** Text and glyphs sitting on an `accent` fill. */
  onAccent: colors.neutral[0],
  /**
   * Unwatched marker. On the dark draft this was a distinct tally red,
   * kept apart from the destructive red; on the app's light palette there
   * is one red and both roles share it. Context separates them — a 6px dot
   * before a title is never mistaken for a Delete button.
   */
  tally: colors.semantic.danger,
  /** Destructive admin controls and error text. */
  danger: colors.semantic.danger,
  /** Borders. */
  hairline: colors.neutral[200],
} as const;

/**
 * Colours for chrome drawn *over a video frame* — the player's controls,
 * the duration chip on a thumbnail. These stay light-on-dark whatever the
 * page behind them is doing, because the surface underneath them is
 * someone's video, not the app canvas.
 *
 * Amber rather than the app's coral: coral on an arbitrary video frame is
 * unreliable, and amber holds up against almost any footage.
 */
export const playerColors = {
  /** Controls and timecodes over video. */
  ink: "#F2F2F0",
  /** Secondary text over video — the total duration, say. */
  inkMute: "rgba(242,242,240,0.55)",
  /** Progress, the active chapter, an engaged control. */
  accent: "#FF9E1B",
  /** The scrim behind the controls, so they hold up over a bright frame. */
  scrim: "rgba(0,0,0,0.35)",
  /** The unplayed part of the seek bar. */
  track: "rgba(255,255,255,0.18)",
  /** Buffered-but-unplayed. */
  trackBuffered: "rgba(255,255,255,0.28)",
} as const;

/**
 * Motion for the Video section. Reduced motion kills all of it — check
 * `useReducedMotion()` from react-native-reanimated at every call site.
 */
export const videoMotion = {
  /** Chrome fade in/out. */
  chromeMs: 220,
  /** Player dismiss. */
  dismissMs: 280,
  /** The dismiss curve, for withTiming({ easing }). */
  dismissBezier: [0.2, 0.8, 0.2, 1] as const,
  /** Every button press scales to this. */
  pressScale: 0.9,
  /** Chrome hides after this long idle. */
  chromeIdleMs: 2800,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  /**
   * Bottom padding for a scrolling screen — enough breathing room under the
   * last row that it doesn't sit flush against the edge of the viewport.
   * Don't reuse it as a general gap.
   */
  huge: 96,
} as const;

export const radii = {
  sm: 6,
  md: 10,
  /** The card radius. */
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

/**
 * The one card shadow. Very soft and low-contrast on purpose — cards should
 * feel like they're resting on the peach canvas, not floating over it.
 *
 * Platform-split because react-native-web deprecated the `shadow*` props in
 * favour of CSS `boxShadow` (using them logs a warning on every render).
 * Native keeps `shadow*` for iOS plus `elevation` for Android, which is the
 * same effect expressed three ways.
 */
/**
 * Deliberately narrower than ViewStyle: react-native's own `boxShadow` type
 * allows an array form that TextStyle doesn't, and spreading a shadow into
 * a text style (the search input does exactly that) fails to typecheck if
 * this is widened to ViewStyle.
 */
type Shadow = {
  boxShadow?: string;
  shadowColor?: string;
  shadowOffset?: { width: number; height: number };
  shadowOpacity?: number;
  shadowRadius?: number;
  elevation?: number;
};

export const shadows = {
  card: Platform.select({
    web: { boxShadow: "0 2px 12px rgba(0, 0, 0, 0.06)" },
    default: {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.06,
      shadowRadius: 12,
      elevation: 2,
    },
  }) as Shadow,
  /** Slightly stronger — for the floating center tab button only. */
  floating: Platform.select({
    web: { boxShadow: "0 4px 16px rgba(0, 0, 0, 0.12)" },
    default: {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.12,
      shadowRadius: 16,
      elevation: 6,
    },
  }) as Shadow,
} as const;

/**
 * Three families, each with one job:
 *   * Cormorant Garamond — display serif for section headers and the
 *     centered titles on banner cards. The app's "voice".
 *   * Inter — everything else: card titles, body copy, buttons, labels.
 *   * Lora — kept for scripture/verse quotations, which want a heavier,
 *     rounder serif than Cormorant.
 */
export const fontFamily = {
  display: "CormorantGaramond_600SemiBold",
  displayRegular: "CormorantGaramond_400Regular",
  heading: "Lora_700Bold",
  verse: "Lora_400Regular",
  regular: "Inter_400Regular",
  italic: "Inter_400Regular_Italic",
  medium: "Inter_500Medium",
  semiBold: "Inter_600SemiBold",
  bold: "Inter_700Bold",

  // ---- Video section only --------------------------------------------
  /** Headers. Uppercase, tight tracking, nothing else. */
  videoDisplay: "BarlowCondensed_700Bold",
  videoRegular: "Barlow_400Regular",
  videoMedium: "Barlow_500Medium",
  videoSemiBold: "Barlow_600SemiBold",
  /** Every number in the Video section. See videoTypography. */
  videoMono: "IBMPlexMono_400Regular",
  videoMonoMedium: "IBMPlexMono_500Medium",
} as const;

export const typography = {
  display: { fontFamily: fontFamily.display, fontSize: 40, lineHeight: 48 },
  h1: { fontFamily: fontFamily.display, fontSize: 32, lineHeight: 40 },
  h2: { fontFamily: fontFamily.display, fontSize: 26, lineHeight: 34 },
  h3: { fontFamily: fontFamily.display, fontSize: 22, lineHeight: 30 },
  /** Shelf headers ("Deity Darshan", "Our Inspirations") — loose tracking. */
  sectionHeader: {
    fontFamily: fontFamily.display,
    fontSize: 22,
    lineHeight: 30,
    letterSpacing: 0.4,
  },
  /** Centered serif title inside a banner card. */
  bannerTitle: {
    fontFamily: fontFamily.display,
    fontSize: 24,
    lineHeight: 32,
    letterSpacing: 0.4,
  },
  /**
   * The devotee's name under the greeting. Deliberately small — the header
   * is a place marker, not the loudest thing on the screen; the banner and
   * darshan hero below it carry the visual weight.
   */
  greetingName: { fontFamily: fontFamily.bold, fontSize: 15, lineHeight: 20 },
  /** Card titles — bold sans, near-black. */
  cardTitle: { fontFamily: fontFamily.bold, fontSize: 17, lineHeight: 24 },
  /** Scripture / verse quotations — Lora regular, not bold. */
  verse: { fontFamily: fontFamily.verse, fontSize: 18, lineHeight: 28 },
  body: { fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 23 },
  bodyMedium: { fontFamily: fontFamily.medium, fontSize: 15, lineHeight: 23 },
  /** Speaker names and other metadata — real italic file, not synthesized. */
  meta: { fontFamily: fontFamily.italic, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 19 },
  label: { fontFamily: fontFamily.semiBold, fontSize: 12, lineHeight: 16 },
} as const;

/**
 * The Video section's type scale — 30 / 15 / 13 / 11 / 10 / 9.
 *
 * The mono-versus-sans split here is load-bearing, not decorative: it is
 * what makes a wall of lectures scannable. **Any number rendered in a
 * non-mono face is a bug** — timecodes, durations, view counts, dates,
 * playback speed, counters. Columns of digits in a proportional face don't
 * line up, and lining up is the entire job of the meta line on a card.
 */
export const videoTypography = {
  /** Screen titles. Uppercase at the call site. */
  display: {
    fontFamily: fontFamily.videoDisplay,
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.3,
  },
  /** Video and section titles. */
  title: { fontFamily: fontFamily.videoSemiBold, fontSize: 15, lineHeight: 20 },
  body: { fontFamily: fontFamily.videoRegular, fontSize: 13, lineHeight: 19 },
  /** View counts, dates, durations — mono, because they are numbers. */
  meta: { fontFamily: fontFamily.videoMono, fontSize: 11, lineHeight: 15 },
  /** Duration chips and timecodes. Mono medium so they hold up on video. */
  timecode: { fontFamily: fontFamily.videoMonoMedium, fontSize: 10, lineHeight: 13 },
  /** Uppercase at the call site, 0.2em of tracking at 10px. */
  label: {
    fontFamily: fontFamily.videoMedium,
    fontSize: 10,
    lineHeight: 13,
    letterSpacing: 2,
  },
  /** Uppercase at the call site, 0.3em of tracking at 9px. */
  eyebrow: {
    fontFamily: fontFamily.videoMedium,
    fontSize: 9,
    lineHeight: 12,
    letterSpacing: 2.7,
  },
} as const;

export const theme = {
  colors,
  spacing,
  radii,
  shadows,
  fontFamily,
  typography,
  videoColors,
  playerColors,
  videoMotion,
  videoTypography,
} as const;

export type Theme = typeof theme;

/**
 * Loads every weight the theme names. The root layout gates rendering
 * behind `fontsLoaded` (splash screen stays up until true) so no screen
 * ever flashes a fallback system font.
 */
export function useAppFonts() {
  const [fontsLoaded, fontError] = useFonts({
    CormorantGaramond_400Regular,
    CormorantGaramond_600SemiBold,
    Lora_400Regular,
    Lora_700Bold,
    Inter_400Regular,
    Inter_400Regular_Italic,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    BarlowCondensed_700Bold,
    Barlow_400Regular,
    Barlow_500Medium,
    Barlow_600SemiBold,
    IBMPlexMono_400Regular,
    IBMPlexMono_500Medium,
  });

  return { fontsLoaded, fontError };
}
