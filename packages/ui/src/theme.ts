import { useFonts, Lora_400Regular, Lora_700Bold } from "@expo-google-fonts/lora";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from "@expo-google-fonts/inter";

// Palette: traditional, warm, devotional. Primary/secondary are two shades
// of saffron (the robe color); accent is gold; background is cream, not
// white, to keep the warm mood — pure-white is reserved for cards so they
// lift off the page.
export const colors = {
  saffron: {
    50: "#FDF2E7",
    100: "#FAE0C4",
    200: "#F4C08A",
    300: "#EEA057",
    400: "#EA8E3C",
    500: "#E67E22", // primary
    600: "#C96B1D", // secondary
    700: "#A8591A",
    800: "#7D4314",
    900: "#4F2B0D",
  },
  gold: {
    50: "#FBF6E6",
    100: "#F4E7BE",
    200: "#ECD489",
    300: "#E3C15C",
    400: "#DAB847",
    500: "#D4AF37", // accent
    600: "#B3922C",
    700: "#8C7222",
    800: "#645118",
    900: "#3D310E",
  },
  neutral: {
    0: "#FFFFFF", // cards
    50: "#FFF8EE", // background
    100: "#F5EBDA",
    200: "#E8D9BF",
    300: "#D3BE9C",
    400: "#AB9A80",
    500: "#877665",
    600: "#655749",
    700: "#453B31",
    800: "#2D2D2D", // text
    900: "#1A1A1A",
  },
  semantic: {
    success: "#12A150",
    warning: "#F59E0B",
    danger: "#E01E37",
  },
  // Aliases matching the spec's own vocabulary — same values as the scale
  // steps above, just easier to reach for at call sites.
  background: "#FFF8EE",
  card: "#FFFFFF",
  text: "#2D2D2D",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  huge: 64,
} as const;

export const radii = {
  sm: 6,
  md: 10,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

// Two families by design: Lora for headings/verse titles/scripture text
// (traditional, devotional feel), Inter for everything interactive — body
// copy, buttons, menus, notifications (stays legible at small sizes).
export const fontFamily = {
  heading: "Lora_700Bold",
  verse: "Lora_400Regular",
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semiBold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
} as const;

export const typography = {
  display: { fontFamily: fontFamily.heading, fontSize: 40, lineHeight: 48 },
  h1: { fontFamily: fontFamily.heading, fontSize: 32, lineHeight: 40 },
  h2: { fontFamily: fontFamily.heading, fontSize: 26, lineHeight: 32 },
  h3: { fontFamily: fontFamily.heading, fontSize: 21, lineHeight: 28 },
  /** Scripture / verse quotations — Lora regular, not bold. */
  verse: { fontFamily: fontFamily.verse, fontSize: 18, lineHeight: 28 },
  body: { fontFamily: fontFamily.regular, fontSize: 16, lineHeight: 23 },
  bodyMedium: { fontFamily: fontFamily.medium, fontSize: 16, lineHeight: 23 },
  caption: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 19 },
  label: { fontFamily: fontFamily.semiBold, fontSize: 12, lineHeight: 16 },
} as const;

export const theme = {
  colors,
  spacing,
  radii,
  fontFamily,
  typography,
} as const;

export type Theme = typeof theme;

/**
 * Loads the Lora (headings/verse) and Inter (body/UI) weights the theme
 * depends on. The root layout gates rendering behind `fontsLoaded` (splash
 * screen stays up until true) so no screen ever flashes a fallback system
 * font.
 */
export function useAppFonts() {
  const [fontsLoaded, fontError] = useFonts({
    Lora_400Regular,
    Lora_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  return { fontsLoaded, fontError };
}
