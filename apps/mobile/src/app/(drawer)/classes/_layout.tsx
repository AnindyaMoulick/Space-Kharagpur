import { Link, Stack } from "expo-router";
import { Pressable, Text } from "react-native";
import { DrawerToggleButton } from "expo-router/drawer";
import { colors, spacing, typography } from "@space-kharagpur/ui";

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
      >
        <Text style={{ fontSize: 16 }}>🏠</Text>
      </Pressable>
    </Link>
  );
}

// Wrapping classes/ in its own Stack keeps "create" as a child push within
// "Classes" instead of leaking out as its own top-level drawer item — same
// reason seva/ has this (see its _layout.tsx).
export default function ClassesLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.neutral[0] },
        headerTitleStyle: { ...typography.h3, color: colors.text },
        headerTintColor: colors.text,
        headerRight: () => <HomeButton />,
      }}
    >
      <Stack.Screen
        name="index"
        options={{ title: "Classes", headerLeft: () => <DrawerToggleButton tintColor={colors.text} /> }}
      />
      <Stack.Screen name="video/index" options={{ title: "Video" }} />
      <Stack.Screen name="video/create" options={{ title: "New Class" }} />
      <Stack.Screen name="video/[classId]" options={{ title: "" }} />
      <Stack.Screen name="audio/index" options={{ title: "Audio" }} />
      <Stack.Screen name="audio/create" options={{ title: "Add Audio" }} />
      <Stack.Screen name="audio/create-folder" options={{ title: "New Folder" }} />
      <Stack.Screen name="audio/[folderId]" options={{ title: "" }} />
    </Stack>
  );
}
