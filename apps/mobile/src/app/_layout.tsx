import { useEffect } from "react";
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { colors, useAppFonts } from "@space-kharagpur/ui";
import { useProfile, useSession } from "@space-kharagpur/api";

SplashScreen.preventAutoHideAsync();

// Classes come from a background sync that runs every 15 minutes, so
// re-fetching the list on every screen focus or app resume buys nothing and
// makes the app feel like it is loading constantly. A 5 minute staleTime
// means a list already in memory renders instantly and only refreshes when
// it could plausibly have changed; pull-to-refresh and the mutations'
// invalidateQueries still force an immediate refetch when it matters.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
    },
  },
});

export default function RootLayout() {
  const { fontsLoaded, fontError } = useAppFonts();
  const { isLoading: isSessionLoading } = useSession();

  const isReady = (fontsLoaded || Boolean(fontError)) && !isSessionLoading;

  useEffect(() => {
    if (isReady) {
      SplashScreen.hideAsync();
    }
  }, [isReady]);

  if (!isReady) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <RootNavigator />
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

function RootNavigator() {
  const { session, isLoading } = useProfile();

  // Splash is already hidden by this point (gated on session/fonts only,
  // not the devotees-row fetch) — a brief blank frame here is preferable to
  // holding the splash screen up for an extra round trip.
  if (isLoading) {
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={Boolean(session)}>
        <Stack.Screen name="(drawer)" />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}
