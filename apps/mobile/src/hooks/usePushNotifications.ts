import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { router } from "expo-router";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import type { Session } from "@supabase/supabase-js";
import { useRegisterPushToken, type PushPlatform } from "@space-kharagpur/api";

// Foreground notifications still show the OS banner/sound — without this
// handler expo-notifications suppresses them while the app is open, which
// would make "New Darshan" pushes silently invisible for anyone actively
// using the app at the time.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function darshanIdFromNotification(response: Notifications.NotificationResponse | null): string | undefined {
  const data = response?.notification.request.content.data as { darshanId?: string } | undefined;
  return data?.darshanId;
}

/**
 * Registers this device's Expo push token once signed in, and deep-links a
 * tapped "New Darshan" notification to /darshan/[id] — both cold-start
 * (app launched by tapping the notification) and while running. Lives in
 * the root layout (see _layout.tsx) rather than a darshan screen because
 * it has to register/listen regardless of which screen is currently open.
 *
 * No-ops on web (expo-notifications' push registration is native-only) and
 * on simulators/emulators (Expo can't issue a push token for those).
 */
export function usePushNotifications(session: Session | null) {
  const registerToken = useRegisterPushToken();
  const hasHandledInitialResponse = useRef(false);

  useEffect(() => {
    if (!session || Platform.OS === "web" || !Device.isDevice) return;

    let cancelled = false;

    async function register() {
      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("default", {
          name: "default",
          importance: Notifications.AndroidImportance.DEFAULT,
        });
      }

      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== "granted") {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== "granted" || cancelled) return;

      // Required for getExpoPushTokenAsync in EAS-built (non-Expo-Go)
      // apps — see the deploy notes for setting this up via `eas init`.
      const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
      const { data: expoPushToken } = await Notifications.getExpoPushTokenAsync(
        projectId ? { projectId } : undefined,
      );
      if (cancelled || !session) return;

      registerToken.mutate({
        devoteeId: session.user.id,
        expoPushToken,
        platform: Platform.OS as PushPlatform,
      });
    }

    register().catch(() => {
      // Permission denial or a missing projectId shouldn't crash app
      // startup — the devotee just won't get Darshan pushes until it's
      // resolved (settings screen surfaces the underlying preference).
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- registerToken is a fresh mutation object every render; only re-run on session change
  }, [session?.user.id]);

  useEffect(() => {
    if (Platform.OS === "web") return;

    // App launched cold by tapping a notification — handle it once.
    if (!hasHandledInitialResponse.current) {
      hasHandledInitialResponse.current = true;
      Notifications.getLastNotificationResponseAsync().then((response) => {
        const darshanId = darshanIdFromNotification(response);
        if (darshanId) router.push({ pathname: "/darshan/[id]", params: { id: darshanId } });
      });
    }

    // App already running (foreground or backgrounded) when tapped.
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const darshanId = darshanIdFromNotification(response);
      if (darshanId) router.push({ pathname: "/darshan/[id]", params: { id: darshanId } });
    });

    return () => subscription.remove();
  }, []);
}
