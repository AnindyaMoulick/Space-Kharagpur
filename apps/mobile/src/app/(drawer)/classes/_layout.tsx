import { Link, Stack } from "expo-router";
import { Pressable, Text } from "react-native";
import { DrawerToggleButton } from "expo-router/drawer";
import { colors, fontFamily, spacing, typography } from "@space-kharagpur/ui";
import { useStackTheme } from "../../../theme/ThemeProvider";

// Top-right shortcut back to the home dashboard, shown on every screen
// in this stack.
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
        hitSlop={6}
      >
        <Text style={{ fontSize: 16 }}>🏠</Text>
      </Pressable>
    </Link>
  );
}

/**
 * The Video screens keep the stack's own header colours — they sit on the
 * same peach canvas as everything else — but take the section's condensed
 * display face, which is the one piece of its own vocabulary they keep.
 */
const videoScreenOptions = {
  headerTitleStyle: {
    fontFamily: fontFamily.videoDisplay,
    fontSize: 20,
    letterSpacing: 0.6,
    color: colors.text,
  },
} as const;

// Wrapping classes/ in its own Stack keeps "create" as a child push within
// "Classes" instead of leaking out as its own top-level drawer item — same
// reason seva/ has this (see its _layout.tsx).
export default function ClassesLayout() {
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
        options={{ title: "Classes", headerLeft: () => <DrawerToggleButton tintColor={colors.text} /> }}
      />
      {/* There's no video/index or audio/index screen: Videos and Audio are
          two tabs on the index screen itself, not routes of their own. */}
      {/* video/create doubles as the edit form (?classId=…), so its title
          is set by the screen itself rather than here. */}
      <Stack.Screen name="video/create" options={{ ...videoScreenOptions, title: "NEW CLASS" }} />
      <Stack.Screen name="video/sections" options={{ ...videoScreenOptions, title: "SECTIONS" }} />
      <Stack.Screen name="video/playlists" options={{ ...videoScreenOptions, title: "CHANNEL PLAYLISTS" }} />
      <Stack.Screen
        name="video/section/[sectionId]"
        options={{ ...videoScreenOptions, title: "" }}
      />
      <Stack.Screen name="video/[classId]" options={{ ...videoScreenOptions, title: "" }} />
      {/* Throwaway — work order item 7. Delete with the route once the
          custom player ships or the phase is rescoped. */}
      <Stack.Screen name="video/bridge-test" options={{ ...videoScreenOptions, title: "BRIDGE TEST" }} />
      {/* YouTube playlists (Videos tab): title set from the playlist. */}
      <Stack.Screen name="playlist/[playlistId]" options={{ title: "" }} />
      <Stack.Screen name="watch/[videoId]" options={{ title: "" }} />
      <Stack.Screen name="audio/create" options={{ title: "Add Audio" }} />
      <Stack.Screen name="audio/create-folder" options={{ title: "New Folder" }} />
      <Stack.Screen name="audio/[folderId]" options={{ title: "" }} />
      <Stack.Screen name="audio/play/[trackId]" options={{ title: "" }} />
    </Stack>
  );
}
