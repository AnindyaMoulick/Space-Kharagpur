import { Link, Stack } from "expo-router";
import { Pressable, Text } from "react-native";
import { DrawerToggleButton } from "expo-router/drawer";
import { colors, spacing, typography } from "@space-kharagpur/ui";
import { useStackTheme } from "../../../theme/ThemeProvider";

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
        <Text style={{ fontSize: 16, lineHeight: 22 }}>🏠</Text>
      </Pressable>
    </Link>
  );
}

// The Yatra tile: registration, family, rooms, train tickets and reports.
// Its own Stack so every section pushes within "Yatra".
export default function YatraLayout() {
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
        options={{ title: "Yatra", headerLeft: () => <DrawerToggleButton tintColor={colors.text} /> }}
      />
      <Stack.Screen name="list" options={{ title: "Yatras" }} />
      <Stack.Screen name="edit" options={{ title: "Yatra Details" }} />
      <Stack.Screen name="my" options={{ title: "My Yatras" }} />
      <Stack.Screen name="family" options={{ title: "My Family" }} />
      <Stack.Screen name="register" options={{ title: "Registration" }} />
      <Stack.Screen name="registrations" options={{ title: "Registration List" }} />
      <Stack.Screen name="rooms" options={{ title: "Rooms" }} />
      <Stack.Screen name="tickets" options={{ title: "Train Tickets" }} />
      <Stack.Screen name="ticket-edit" options={{ title: "Ticket" }} />
      <Stack.Screen name="reports" options={{ title: "Reports" }} />
    </Stack>
  );
}
