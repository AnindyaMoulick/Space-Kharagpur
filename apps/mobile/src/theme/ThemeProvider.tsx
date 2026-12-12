import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, StyleSheet, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SystemUI from "expo-system-ui";
import { useProfile, useUpdateDevotee } from "@space-kharagpur/api";
import { DEFAULT_THEME_ID, getTheme, type AppTheme, type ThemeId } from "./themes";

const STORAGE_KEY = "space-kharagpur-theme";

type ThemeContextValue = { theme: AppTheme; setTheme: (id: ThemeId) => void };

const ThemeContext = createContext<ThemeContextValue>({
  theme: getTheme(DEFAULT_THEME_ID),
  setTheme: () => undefined,
});

/**
 * Reads the saved theme from the phone before anything draws. The root
 * layout keeps the splash screen up until `useThemeLoaded()` is true, so the
 * first screen already has the right colours (no flash of the default).
 */
let initialId: ThemeId | null = null;
let loadPromise: Promise<void> | null = null;
function loadSavedTheme(): Promise<void> {
  loadPromise ??= AsyncStorage.getItem(STORAGE_KEY)
    .then((id) => {
      initialId = id ? getTheme(id).id : null;
    })
    .catch(() => undefined);
  return loadPromise;
}

export function useThemeLoaded(): boolean {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    loadSavedTheme().then(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, []);
  return loaded;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  // The phone's saved choice (or one made just now); null = never chosen
  // on this phone, so the profile's theme (a choice made on another
  // device) or the default applies.
  const [chosen, setChosen] = useState<ThemeId | null>(() => initialId);
  const { devotee } = useProfile();
  const updateDevotee = useUpdateDevotee();
  const syncedFor = useRef<string | null>(null);
  const theme = getTheme(chosen ?? devotee?.theme ?? DEFAULT_THEME_ID);

  // The colour change: a half-strength tint of the old background fades out
  // over the new colours, so the switch eases instead of snapping.
  const [fade] = useState(() => new Animated.Value(0));
  const [fadeColor, setFadeColor] = useState<string | null>(null);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.background).catch(() => undefined);
  }, [theme.background]);

  const saveToProfile = useCallback(
    (id: ThemeId) => {
      if (!devotee) return;
      // Fails quietly if the database column isn't there yet: the phone
      // still remembers the choice.
      updateDevotee.mutate({ id: devotee.id, theme: id }, { onError: () => undefined });
    },
    [devotee, updateDevotee],
  );

  // Once per sign-in: remember a profile theme on this phone, or save this
  // phone's choice to a profile that has none yet.
  useEffect(() => {
    if (!devotee || syncedFor.current === devotee.id) return;
    syncedFor.current = devotee.id;
    if (chosen == null && devotee.theme) {
      AsyncStorage.setItem(STORAGE_KEY, getTheme(devotee.theme).id).catch(() => undefined);
    } else if (chosen != null && !devotee.theme) {
      saveToProfile(chosen);
    }
  }, [devotee, chosen, saveToProfile]);

  const setTheme = useCallback(
    (id: ThemeId) => {
      if (id === theme.id) return;
      setFadeColor(theme.background);
      fade.setValue(0.5);
      Animated.timing(fade, { toValue: 0, duration: 280, useNativeDriver: true }).start(() => setFadeColor(null));
      setChosen(id);
      AsyncStorage.setItem(STORAGE_KEY, id).catch(() => undefined);
      saveToProfile(id);
    },
    [fade, saveToProfile, theme],
  );

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme]);

  return (
    <ThemeContext.Provider value={value}>
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        {children}
        {fadeColor ? (
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { backgroundColor: fadeColor, opacity: fade }]}
          />
        ) : null}
      </View>
    </ThemeContext.Provider>
  );
}

export function useTheme(): AppTheme {
  return useContext(ThemeContext).theme;
}

export function useSetTheme(): (id: ThemeId) => void {
  return useContext(ThemeContext).setTheme;
}

/**
 * Styles that follow the theme. Pass a factory defined at module level
 * (so it's stable); the styles are rebuilt only when the theme changes.
 *
 *   const makeStyles = (t: AppTheme) => StyleSheet.create({ ... });
 *   const styles = useThemedStyles(makeStyles);
 */
export function useThemedStyles<T>(factory: (theme: AppTheme) => T): T {
  const theme = useTheme();
  return useMemo(() => factory(theme), [factory, theme]);
}

/**
 * Navigator options that colour every screen header and screen canvas with
 * the theme. Spread at the end of a Stack's screenOptions.
 */
export function useStackTheme() {
  const theme = useTheme();
  return useMemo(
    () => ({
      headerStyle: { backgroundColor: theme.header },
      headerTintColor: theme.headerText,
      contentStyle: { backgroundColor: theme.background },
    }),
    [theme],
  );
}
