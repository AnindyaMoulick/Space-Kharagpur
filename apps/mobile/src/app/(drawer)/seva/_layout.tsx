import { Link, Stack } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { DrawerToggleButton } from "expo-router/drawer";
import { useProfile } from "@space-kharagpur/api";
import { colors, spacing, typography } from "@space-kharagpur/ui";

function CreateServiceButton() {
  return (
    <Link href="/seva/create" asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="New seva"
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
        <Text style={{ color: colors.card, fontSize: 20, lineHeight: 22 }}>+</Text>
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

// Wrapping seva/ in its own Stack keeps [serviceId] as a child push within
// "Seva" instead of leaking out as its own top-level drawer item — the
// Drawer navigator only auto-collapses this for entries that declare a
// nested layout, unlike Tabs.
export default function SevaLayout() {
  const { isAdmin } = useProfile();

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
        options={{
          title: "Seva",
          headerLeft: () => <DrawerToggleButton tintColor={colors.text} />,
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              {isAdmin && <CreateServiceButton />}
              <HomeButton />
            </View>
          ),
        }}
      />
      <Stack.Screen name="[serviceId]" options={{ title: "" }} />
      <Stack.Screen name="create" options={{ title: "New Seva" }} />
    </Stack>
  );
}
