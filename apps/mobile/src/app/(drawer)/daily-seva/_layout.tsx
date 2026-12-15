import { Link, Stack } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { DrawerToggleButton } from "expo-router/drawer";
import { colors, fontFamily, spacing } from "@space-kharagpur/ui";
import { useStackTheme } from "../../../theme/ThemeProvider";
import { SevaReportButton } from "../../../components/SevaReportButton";

// Same top-right home shortcut the other sections carry.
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

/**
 * Own Stack, for the same reason as seva/ and classes/: it keeps this
 * section's screens as pushes inside "Daily Seva" instead of leaking out as
 * extra top-level drawer entries.
 *
 * The title is set here rather than in the screen because it's the one bit
 * of chrome that never changes — the Schedule/My Bookings switch below it is
 * an in-screen tab bar, not navigation.
 */
export default function DailySevaLayout() {
  const stackTheme = useStackTheme();
  return (
    <Stack
      screenOptions={{
        // Smaller than the app's h3: the title is three words in caps, which
        // at 22pt serif wraps on a narrow phone. (Only fontFamily/fontSize/
        // fontWeight/color are accepted here — no letterSpacing.)
        headerTitleStyle: {
          fontFamily: fontFamily.display,
          fontSize: 18,
          color: colors.textPrimary,
        },
        headerRight: () => <HomeButton />,
        ...stackTheme,
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          title: "DAILY SEVA SCHEDULE",
          headerLeft: () => <DrawerToggleButton tintColor={colors.textPrimary} />,
          headerRight: () => (
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <SevaReportButton kind="daily" />
              <HomeButton />
            </View>
          ),
        }}
      />
    </Stack>
  );
}
