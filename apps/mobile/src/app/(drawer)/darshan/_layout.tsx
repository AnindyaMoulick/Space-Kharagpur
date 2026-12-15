import { Link, Stack } from "expo-router";
import { Pressable, Text } from "react-native";
import { DrawerToggleButton } from "expo-router/drawer";
import { colors, spacing, typography } from "@space-kharagpur/ui";
import { useStackTheme } from "../../../theme/ThemeProvider";

// Top-right shortcut back to the home dashboard — same pattern as
// classes/_layout.tsx and (drawer)/_layout.tsx's HomeButton.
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

// Wrapping darshan/ in its own Stack keeps archive/[id]/favorites/upload as
// child pushes within "Darshan" instead of leaking out as top-level drawer
// items — same reason classes/ and seva/ have this.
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
      <Stack.Screen
        name="index"
        options={{ title: "Darshan", headerLeft: () => <DrawerToggleButton tintColor={colors.text} /> }}
      />
      {/* Darshan now comes from the public Google Drive folder (see
          hooks/useDriveDarshan.ts). The old in-app archive, favorites and
          upload screens are no longer linked from anywhere; they stay
          registered so an old link still opens rather than crashing. */}
      <Stack.Screen name="schedule" options={{ title: "Darshan Schedule" }} />
      <Stack.Screen name="archive" options={{ title: "Archive" }} />
      <Stack.Screen name="favorites" options={{ title: "Favorites" }} />
      <Stack.Screen name="upload" options={{ title: "Add Darshan" }} />
      {/* Full-screen viewer manages its own header (dark, auto-hiding overlay) — see [id].tsx. */}
      <Stack.Screen name="[id]" options={{ headerShown: false }} />
    </Stack>
  );
}
