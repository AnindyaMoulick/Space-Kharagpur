import { Link, Stack } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { DrawerToggleButton } from "expo-router/drawer";
import { useCan } from "@space-kharagpur/api";
import { colors, spacing, typography } from "@space-kharagpur/ui";
import { useStackTheme } from "../../../theme/ThemeProvider";

function HeaderIconButton({ href, label, glyph, filled }: { href: string; label: string; glyph: string; filled?: boolean }) {
  return (
    <Link href={href as never} asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        style={{
          width: 32,
          height: 32,
          borderRadius: 16,
          backgroundColor: filled ? colors.saffron[500] : colors.neutral[100],
          alignItems: "center",
          justifyContent: "center",
          marginRight: spacing.md,
        }}
      >
        <Text style={{ color: filled ? colors.card : colors.text, fontSize: filled ? 20 : 16, lineHeight: 22 }}>
          {glyph}
        </Text>
      </Pressable>
    </Link>
  );
}

// Forms & Attendance admin area. Its own Stack so event detail, the form
// builder and the share screen push within "Events" rather than appearing
// as drawer items of their own.
export default function EventsLayout() {
  const stackTheme = useStackTheme();
  const canManage = useCan().can("manage_events");

  return (
    <Stack
      screenOptions={{
        headerTitleStyle: { ...typography.h3, color: colors.text },
        headerRight: () => <HeaderIconButton href="/" label="Go to home" glyph="🏠" />,
        ...stackTheme,
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          title: "Events & Forms",
          headerLeft: () => <DrawerToggleButton tintColor={colors.text} />,
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              {canManage && <HeaderIconButton href="/events/lists" label="Form dropdown lists" glyph="☰" />}
              {canManage && <HeaderIconButton href="/events/edit" label="New event" glyph="+" filled />}
              <HeaderIconButton href="/" label="Go to home" glyph="🏠" />
            </View>
          ),
        }}
      />
      <Stack.Screen name="[eventId]" options={{ title: "Event" }} />
      <Stack.Screen name="edit" options={{ title: "New Event" }} />
      <Stack.Screen name="form-edit" options={{ title: "New Form" }} />
      <Stack.Screen name="share" options={{ title: "Share Form" }} />
      <Stack.Screen name="responses" options={{ title: "Responses" }} />
      <Stack.Screen name="lists" options={{ title: "Dropdown Lists" }} />
    </Stack>
  );
}
