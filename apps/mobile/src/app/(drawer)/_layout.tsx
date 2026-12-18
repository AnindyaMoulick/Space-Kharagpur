import { Drawer } from "expo-router/drawer";
import { DrawerContentScrollView, DrawerItemList } from "expo-router/drawer";
import type { DrawerContentComponentProps } from "expo-router/drawer";
import { Link } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useCan } from "@space-kharagpur/api";
import { colors, spacing, typography } from "@space-kharagpur/ui";
import { useTheme } from "../../theme/ThemeProvider";

// Top-right shortcut back to the home dashboard, shown on every drawer
// screen except the home screen itself.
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

// Custom drawer header above the auto-generated item list — this is the
// "left hand side expandable panel" that lets a devotee jump between
// sections without going back to the home dashboard.
function DrawerContent(props: DrawerContentComponentProps) {
  const theme = useTheme();
  return (
    <DrawerContentScrollView {...props}>
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.lg }}>
        <Text style={{ ...typography.h3, color: theme.text }}>Space Kharagpur</Text>
      </View>
      <DrawerItemList {...props} />
    </DrawerContentScrollView>
  );
}

export default function DrawerLayout() {
  const { can, canAny } = useCan();

  return (
    <DrawerNavigator
      show={{
        approvals: can("manage_seva"),
        events: canAny(["manage_events", "view_event_reports"]),
        checkIn: canAny(["manage_attendance", "manage_prasadam"]),
      }}
    />
  );
}

/** Which permission-gated menu items this devotee sees. */
type MenuAccess = { approvals: boolean; events: boolean; checkIn: boolean };

function DrawerNavigator({ show }: { show: MenuAccess }) {
  const theme = useTheme();
  return (
    <Drawer
      drawerContent={DrawerContent}
      screenOptions={{
        headerStyle: { backgroundColor: theme.header },
        headerTitleStyle: { ...typography.h3, color: theme.headerText },
        headerTintColor: theme.headerText,
        sceneStyle: { backgroundColor: theme.background },
        drawerStyle: { backgroundColor: theme.surface },
        drawerActiveTintColor: theme.accent,
        drawerActiveBackgroundColor: theme.accentSoft,
        drawerInactiveTintColor: theme.textSecondary,
        drawerLabelStyle: { ...typography.bodyMedium },
      }}
    >
      {/* Home draws its own header — greeting, paisley watermark, avatar —
          so the navigator's one would just stack a second bar above it. The
          menu button lives inside that custom header instead. */}
      <Drawer.Screen
        name="index"
        options={{ title: "Space Kharagpur", drawerLabel: "Home", headerShown: false }}
      />
      {/* seva/, classes/, and darshan/ each manage their own header via a
          nested Stack (see their _layout.tsx) — headerShown: false here
          avoids a double header for those sections. */}
      <Drawer.Screen name="seva" options={{ drawerLabel: "Seva", headerShown: false }} />
      <Drawer.Screen
        name="daily-seva"
        options={{ drawerLabel: "Daily Seva", headerShown: false }}
      />
      <Drawer.Screen name="classes" options={{ drawerLabel: "Classes", headerShown: false }} />
      <Drawer.Screen name="darshan" options={{ drawerLabel: "Darshan", headerShown: false }} />
      <Drawer.Screen
        name="notifications"
        options={{ drawerLabel: "Notifications", headerShown: false }}
      />
      {/* Vaishnava calendar. Draws its own header (back button, title). */}
      <Drawer.Screen name="calendar" options={{ title: "Events", drawerLabel: "Events", headerShown: false }} />
      {/* Yatra: its own Stack (registration, rooms, tickets, reports). */}
      <Drawer.Screen name="yatras" options={{ drawerLabel: "Yatras", headerShown: false }} />
      <Drawer.Screen
        name="devotees"
        options={{ title: "Devotees", drawerLabel: "Devotees", headerRight: () => <HomeButton /> }}
      />
      <Drawer.Screen
        name="contact-admin"
        options={{ drawerLabel: "Contact Admin", headerShown: false }}
      />
      {/* Conditionally mounting/unmounting a <Drawer.Screen> here doesn't
          actually hide it — expo-router auto-discovers approvals.tsx as a
          route from the filesystem regardless of whether it's declared
          here, so `{isAdmin && <Drawer.Screen .../>}` still let it show up
          in the menu for every user. The screen has to stay declared;
          drawerItemStyle: display: "none" is what actually removes it from
          the menu for non-admins (the screen component itself also
          double-checks the permission — see approvals.tsx — in case someone
          navigates to the URL directly on web). */}
      <Drawer.Screen
        name="approvals"
        options={{
          title: "Approvals",
          drawerLabel: "Approvals",
          headerRight: () => <HomeButton />,
          drawerItemStyle: show.approvals ? undefined : { display: "none" },
        }}
      />
      {/* Forms & Attendance area. Hidden the same way as approvals (see the
          note above); each screen re-checks the permission. */}
      <Drawer.Screen
        name="events"
        options={{
          drawerLabel: "Events & Forms",
          headerShown: false,
          drawerItemStyle: show.events ? undefined : { display: "none" },
        }}
      />
      {/* Attendance and prasad check-in: manage_attendance or manage_prasadam.
          Hidden the same way as approvals; the screen re-checks. */}
      <Drawer.Screen
        name="check-in"
        options={{
          title: "Check-in",
          drawerLabel: "Check-in",
          headerRight: () => <HomeButton />,
          drawerItemStyle: show.checkIn ? undefined : { display: "none" },
        }}
      />
      {/* Home Announcements / Events (See All, detail, editors) and the
          full-screen image viewer: opened from home only, so not listed. */}
      <Drawer.Screen name="announcements" options={{ headerShown: false, drawerItemStyle: { display: "none" } }} />
      <Drawer.Screen name="temple-events" options={{ headerShown: false, drawerItemStyle: { display: "none" } }} />
      <Drawer.Screen name="programs" options={{ headerShown: false, drawerItemStyle: { display: "none" } }} />
      <Drawer.Screen
        name="image-viewer"
        options={{ headerShown: false, swipeEnabled: false, drawerItemStyle: { display: "none" } }}
      />
      {/* Opened from the gear on the home header only, so not listed here. */}
      <Drawer.Screen
        name="settings"
        options={{
          title: "Settings",
          headerRight: () => <HomeButton />,
          drawerItemStyle: { display: "none" },
        }}
      />
      <Drawer.Screen
        name="profile"
        options={{ title: "Profile", drawerLabel: "Profile", headerRight: () => <HomeButton /> }}
      />
    </Drawer>
  );
}
