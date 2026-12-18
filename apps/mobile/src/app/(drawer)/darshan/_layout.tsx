import { Link, Stack } from "expo-router";
import { Pressable, Text } from "react-native";
import { colors, spacing, typography } from "@space-kharagpur/ui";
import { useStackTheme } from "../../../theme/ThemeProvider";

// Top-right shortcut back to the home dashboard — used by the Schedule and admin editor screens.
function HomeButton() {
  return (
    <Link href="/" asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Go to home"
        style={{
          width: 32,
          height: 32,
          borderRadius: 16,
          backgroundColor: colors.neutral[100],
          alignItems: "center",
          justifyContent: "center",
          marginRight: spacing.md,
        }}
      >
        <Text style={{ fontSize: 16 }}>🏠</Text>
      </Pressable>
    </Link>
  );
}

// Wrapping darshan/ in its own Stack keeps favorites, album/[albumId], upload,
// album-edit, and schedule as child routes within "Darshan" instead of leaking
// out as top-level drawer items.
export default function DarshanLayout() {
  const stackTheme = useStackTheme();
  return (
    <Stack
      screenOptions={{
        headerTitleStyle: { ...typography.h3, color: colors.text },
        headerRight: () => <HomeButton />,
        ...stackTheme,
      }}
    >
      {/* Main Deity Darshan, Favorites, and Album screens draw their own
          cream/peach top bar with Back, Favorites heart, and Profile icons. */}
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="favorites" options={{ headerShown: false }} />
      <Stack.Screen name="album/[albumId]" options={{ headerShown: false }} />
      <Stack.Screen name="upload" options={{ title: "Daily Drive Link" }} />
      <Stack.Screen name="album-edit" options={{ title: "Festival Album" }} />
      <Stack.Screen name="schedule" options={{ title: "Darshan Schedule" }} />
    </Stack>
  );
}
