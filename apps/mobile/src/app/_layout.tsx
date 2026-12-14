import { useEffect } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { radii, spacing, typography, useAppFonts } from "@space-kharagpur/ui";
import { signOut, useLiveUpdates, useProfile, useSession } from "@space-kharagpur/api";
import { usePushNotifications } from "../hooks/usePushNotifications";
import { WelcomeOverlay } from "../components/WelcomeOverlay";
import { UpdateBanner } from "../components/UpdateBanner";
import { ThemeProvider, useTheme, useThemeLoaded } from "../theme/ThemeProvider";
import { SafeBottomFrame } from "../components/safeArea";
import { trimCaches } from "../utils/cacheLimit";

SplashScreen.preventAutoHideAsync();

// gcTime has to be at least as long as the persister's maxAge (24h below)
// — anything shorter and the in-memory cache would evict an entry before
// it's ever worth restoring from storage. This is what makes "last fetched
// darshans stay viewable offline" (see docs on /darshan) actually work:
// AsyncStorage keeps the last-persisted snapshot around across app restarts,
// not just backgrounding.
const queryClient = new QueryClient({
  defaultOptions: { queries: { gcTime: 1000 * 60 * 60 * 24 } },
});

const asyncStoragePersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: "space-kharagpur-query-cache",
});

export default function RootLayout() {
  const { fontsLoaded, fontError } = useAppFonts();
  const { isLoading: isSessionLoading } = useSession();

  // The saved theme is read before the splash hides, so the first screen
  // already has the right colours.
  const themeLoaded = useThemeLoaded();
  const isReady = (fontsLoaded || Boolean(fontError)) && !isSessionLoading && themeLoaded;

  useEffect(() => {
    if (isReady) {
      SplashScreen.hideAsync();
      // Keep the on-device image/temp cache bounded (see utils/cacheLimit).
      // Delayed so it never competes with the first screen.
      const timer = setTimeout(trimCaches, 15000);
      return () => clearTimeout(timer);
    }
  }, [isReady]);

  if (!isReady) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{
          persister: asyncStoragePersister,
          maxAge: 1000 * 60 * 60 * 24,
          // Bump this whenever a cached query's data shape changes in a
          // way old persisted data can't safely rehydrate into (e.g. the
          // darshan-favorites Set/array fix) — mismatched buster values
          // make the persister discard the old cache instead of restoring
          // it, so this is the "invalidate everyone's stale local cache"
          // switch. v2: darshan favorites moved from a persisted Set
          // (silently corrupts to `{}` through JSON, see
          // queries/darshanFavorites.ts) to a plain array.
          buster: "v2",
        }}
      >
        <ThemeProvider>
          <ThemedStatusBar />
          {/* Keeps every screen above the phone's navigation bar; see
              components/safeArea.tsx. */}
          <SafeBottomFrame>
            <RootNavigator />
          </SafeBottomFrame>
        </ThemeProvider>
      </PersistQueryClientProvider>
      <UpdateBanner />
      {/* App launch screen only. The web build mostly serves public form
          links (/f/…), where a 4 s launch sequence would just be in the way. */}
      {Platform.OS !== "web" && <WelcomeOverlay />}
    </GestureHandlerRootView>
  );
}

/**
 * Status bar icons follow the theme. Every theme's top bar is a bright
 * colour, so this is "dark" icons today; "auto" is never used because it
 * follows the phone's dark mode, not the app's.
 */
function ThemedStatusBar() {
  const theme = useTheme();
  return <StatusBar style={theme.statusBar} />;
}

function RootNavigator() {
  const { session, isLoading, isRemoved } = useProfile();
  // Registers this device for push notifications once signed in, and opens
  // the right screen when one is tapped. Lives here because it has to run
  // whichever screen is open.
  usePushNotifications(session, Boolean(session) && !isLoading && !isRemoved);
  // Admin changes show on every phone within about a second, and screens
  // refetch when the app comes back from the background.
  useLiveUpdates(!isRemoved);

  // Splash is already hidden by this point (gated on session/fonts only,
  // not the devotees-row fetch) — a brief blank frame here is preferable to
  // holding the splash screen up for an extra round trip.
  if (isLoading) {
    return <BlankScreen />;
  }

  // An admin removed this devotee. The database already refuses them
  // everything; this just says so instead of showing empty screens.
  if (session && isRemoved) {
    return <RemovedScreen />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={Boolean(session)}>
        <Stack.Screen name="(drawer)" />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="login" />
      </Stack.Protected>
      {/* Public form pages: open to everyone, signed in or not. */}
      <Stack.Screen name="f/[slug]" options={{ title: "Form" }} />
    </Stack>
  );
}

function RemovedScreen() {
  const theme = useTheme();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.background,
        alignItems: "center",
        justifyContent: "center",
        padding: spacing.xl,
        gap: spacing.lg,
      }}
    >
      <Text style={{ ...typography.h3, color: theme.text, textAlign: "center" }}>Your access has been removed</Text>
      <Text style={{ ...typography.body, color: theme.textSecondary, textAlign: "center" }}>
        An admin has removed your account from Space Kharagpur. If you think this is a mistake, please speak to a
        temple admin.
      </Text>
      <Pressable
        onPress={() => signOut()}
        accessibilityRole="button"
        style={{
          backgroundColor: theme.accent,
          paddingHorizontal: spacing.xl,
          paddingVertical: spacing.md,
          borderRadius: radii.md,
        }}
      >
        <Text style={{ ...typography.label, color: "#FFFFFF" }}>Sign out</Text>
      </Pressable>
    </View>
  );
}

function BlankScreen() {
  const theme = useTheme();
  return <View style={{ flex: 1, backgroundColor: theme.background }} />;
}
