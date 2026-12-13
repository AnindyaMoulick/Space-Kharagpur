import { Stack } from "expo-router";
import { DrawerToggleButton } from "expo-router/drawer";
import { typography } from "@space-kharagpur/ui";
import { useStackTheme, useTheme } from "../../../theme/ThemeProvider";
import { HomeShortcut } from "../../../components/homeContent/listParts";

// Own Stack so the list, detail and editor push inside "Announcements" instead of
// appearing as drawer items of their own.
export default function Layout() {
  const stackTheme = useStackTheme();
  const theme = useTheme();
  return (
    <Stack
      screenOptions={{
        headerTitleStyle: { ...typography.h3, color: theme.headerText },
        headerRight: () => <HomeShortcut />,
        ...stackTheme,
      }}
    >
      <Stack.Screen name="index" options={{ title: "Announcements", headerLeft: () => <DrawerToggleButton tintColor={theme.headerText} /> }} />
      <Stack.Screen name="edit" options={{ title: "Announcement" }} />
    </Stack>
  );
}
