import { Link, Stack } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { DrawerToggleButton } from "expo-router/drawer";
import { useCan } from "@space-kharagpur/api";
import { colors, spacing, typography } from "@space-kharagpur/ui";
import { useStackTheme } from "../../../theme/ThemeProvider";

function ComposeButton() {
  return (
    <Link href="/notifications/compose" asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Compose notification"
        style={{
          width: 32,
          height: 32,
          borderRadius: 16,
          backgroundColor: colors.saffron[500],
          alignItems: "center",
          justifyContent: "center",
          marginRight: spacing.md,
        }}
      >
        <Text style={{ color: colors.neutral[0], fontSize: 20, lineHeight: 22 }}>+</Text>
      </Pressable>
    </Link>
  );
}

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

// Same nested-Stack pattern as seva/_layout.tsx, so [notificationId] and
// compose stay children of "Notifications" instead of their own drawer
// items. The "+" compose shortcut only shows for admins (compose itself
// still refuses non-admins if reached directly).
export default function NotificationsLayout() {
  const stackTheme = useStackTheme();
  const canManage = useCan().can("manage_announcements");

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
        options={{
          title: "Notifications",
          headerLeft: () => <DrawerToggleButton tintColor={colors.text} />,
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              {canManage && <ComposeButton />}
              <HomeButton />
            </View>
          ),
        }}
      />
      <Stack.Screen name="[notificationId]" options={{ title: "" }} />
      <Stack.Screen name="compose" options={{ title: "Compose" }} />
    </Stack>
  );
}
