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

export default function ContactAdminLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.card },
        headerTitleStyle: { ...typography.h3, color: colors.text },
        headerTintColor: colors.text,
        headerRight: () => <HomeButton />,
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          title: "Contact Admin",
          headerLeft: () => <DrawerToggleButton tintColor={colors.text} />,
        }}
      />
      <Stack.Screen name="[devoteeId]" options={{ title: "" }} />
    </Stack>
  );
}
