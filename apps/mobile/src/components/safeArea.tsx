import { createContext, useCallback, useContext, useSyncExternalStore, type ReactNode } from "react";
import { View } from "react-native";
import { useFocusEffect } from "expo-router";
import { SafeAreaInsetsContext, useSafeAreaInsets, type EdgeInsets } from "react-native-safe-area-context";
import { useTheme } from "../theme/ThemeProvider";

/*
 * The app draws edge-to-edge (enforced on Android 15 and by Expo since SDK
 * 54), so every screen's bottom edge sits under the phone's navigation bar
 * (the 3-button bar or the gesture handle) unless something makes room.
 *
 * Rather than each screen remembering to pad itself, SafeBottomFrame wraps
 * the whole navigator once: it pads the app by the bottom inset, so every
 * screen — chat inputs, bottom buttons, floating "+", the last row of a long
 * list — ends above the navigation bar. Inside the frame the bottom inset
 * is reported as 0, so the few screens that already added
 * `useSafeAreaInsets().bottom` themselves don't count it twice.
 *
 * Two exceptions, both handled here:
 * - Full-screen viewers (photo/poster viewers) want their black background
 *   to run under the bar. They call `useFullBleed()`; while such a screen is
 *   focused the frame drops its padding and the real inset is reported again,
 *   so the screen places its own controls.
 * - React Native <Modal>s open in their own edge-to-edge window, outside the
 *   frame's padding. Bottom sheets inside one use `useWindowBottomInset()`.
 */

let fullBleedCount = 0;
const listeners = new Set<() => void>();
function setFullBleed(delta: number) {
  fullBleedCount = Math.max(0, fullBleedCount + delta);
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const getFullBleed = () => fullBleedCount > 0;

/** The real window insets, kept available below the frame's override. */
const WindowInsetsContext = createContext<EdgeInsets | null>(null);

export function SafeBottomFrame({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const fullBleed = useSyncExternalStore(subscribe, getFullBleed, getFullBleed);

  return (
    <View
      style={{
        flex: 1,
        paddingBottom: fullBleed ? 0 : insets.bottom,
        backgroundColor: fullBleed ? "#000000" : theme.background,
      }}
    >
      <WindowInsetsContext.Provider value={insets}>
        <SafeAreaInsetsContext.Provider value={fullBleed ? insets : { ...insets, bottom: 0 }}>
          {children}
        </SafeAreaInsetsContext.Provider>
      </WindowInsetsContext.Provider>
    </View>
  );
}

/**
 * For full-screen media screens: while focused, content runs under the
 * navigation bar and `useSafeAreaInsets().bottom` is the real value again.
 */
export function useFullBleed() {
  useFocusEffect(
    useCallback(() => {
      setFullBleed(1);
      return () => setFullBleed(-1);
    }, []),
  );
}

/**
 * Bottom inset of the whole window, for content inside a React Native
 * <Modal> (which draws edge-to-edge in its own window, outside the frame).
 */
export function useWindowBottomInset(): number {
  const windowInsets = useContext(WindowInsetsContext);
  const insets = useSafeAreaInsets();
  return (windowInsets ?? insets).bottom;
}
