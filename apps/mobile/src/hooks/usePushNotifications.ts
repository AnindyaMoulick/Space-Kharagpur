import { useEffect, useRef } from "react";
import { Alert, Platform } from "react-native";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Session } from "@supabase/supabase-js";
import { refreshForPush, useRegisterPushToken, type PushPlatform } from "@space-kharagpur/api";

/** Android channel the send-push edge function targets. Keep in sync. */
export const TEMPLE_UPDATES_CHANNEL = "temple-updates";
const EXPLAINED_KEY = "push-permission-explained";

// Show notifications while the app is open too; without this handler
// expo-notifications keeps them silent in the foreground.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// expo-notifications throws on web when asked for the last tapped
// notification, which left the public web form a blank page. Web gets no
// pushes, so there is never a tapped one to open.
const useLastNotificationResponse =
  Platform.OS === "web" ? () => null : Notifications.useLastNotificationResponse;

async function createChannels() {
  if (Platform.OS !== "android") return;
  // Notices, announcements, events, programs and chat (heads-up + sound).
  await Notifications.setNotificationChannelAsync(TEMPLE_UPDATES_CHANNEL, {
    name: "Temple Updates",
    description: "Seva, Daily Seva, notices, announcements, events, programs and messages",
    importance: Notifications.AndroidImportance.HIGH,
    sound: "default",
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#E67E22",
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
  // Darshan and new-class pushes still arrive on the default channel.
  await Notifications.setNotificationChannelAsync("default", {
    name: "Darshan and classes",
    importance: Notifications.AndroidImportance.HIGH,
    sound: "default",
  });
}

/** One short explanation before the system prompt, the first time only. */
function explainFirst(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      "Turn on notifications?",
      "Get new Seva and Daily Seva, notices, announcements, events, programs and replies from the temple admins as soon as they're posted.",
      [
        { text: "Not now", style: "cancel", onPress: () => resolve(false) },
        { text: "Continue", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

async function ensurePermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  if (!(await AsyncStorage.getItem(EXPLAINED_KEY))) {
    await AsyncStorage.setItem(EXPLAINED_KEY, "1");
    if (!(await explainFirst())) return false;
  }
  // Android 13+ shows the POST_NOTIFICATIONS prompt here; iOS its own.
  const { granted } = await Notifications.requestPermissionsAsync();
  return granted;
}

type PushData = {
  type?: "notice" | "announcement" | "event" | "program" | "chat" | "seva" | "daily_seva";
  id?: string;
  /** Daily Seva: the day it is on (YYYY-MM-DD). */
  date?: string;
  imageUrl?: string;
  title?: string;
  devoteeId?: string;
  role?: "admin" | "devotee";
  darshanId?: string;
};

/** Opens the screen a tapped notification is about. */
function openFromNotification(data: PushData) {
  switch (data.type) {
    case "notice":
      if (data.id) router.push({ pathname: "/notifications/[notificationId]", params: { notificationId: data.id } });
      return;
    case "announcement":
      if (data.imageUrl) router.push({ pathname: "/image-viewer", params: { uri: data.imageUrl, title: data.title ?? "" } });
      else router.push({ pathname: "/announcements", params: data.id ? { id: data.id } : {} });
      return;
    case "seva":
      if (data.id) router.push({ pathname: "/seva/[serviceId]", params: { serviceId: data.id } });
      else router.push("/seva");
      return;
    case "daily_seva":
      router.push({ pathname: "/daily-seva", params: data.date ? { date: data.date } : {} });
      return;
    case "event":
      if (data.id) router.push({ pathname: "/temple-events/[id]", params: { id: data.id } });
      return;
    case "program":
      router.push("/programs");
      return;
    case "chat":
      if (data.role === "admin" && data.devoteeId) {
        router.push({ pathname: "/contact-admin/[devoteeId]", params: { devoteeId: data.devoteeId } });
      } else {
        router.push("/contact-admin");
      }
      return;
  }
  // Old "new Darshan" pushes carried a darshanId; the photos now live in Drive.
  if (data.darshanId) router.push("/darshan");
}

/**
 * Once signed in: creates the notification channels, asks for permission
 * (with a one-line explanation first), saves this device's Expo push token
 * against the devotee and re-saves it whenever it changes. Also opens the
 * right screen when a notification is tapped — whether the app was open,
 * in the background or closed.
 *
 * `ready` is true once the signed-in navigator is on screen, so a tap that
 * launched the app is only acted on when there is somewhere to go.
 *
 * Sign-out removes the token again (signOut in packages/api).
 */
export function usePushNotifications(session: Session | null, ready: boolean) {
  const registerToken = useRegisterPushToken();
  const queryClient = useQueryClient();
  const lastResponse = useLastNotificationResponse();
  const handledResponseId = useRef<string | null>(null);
  const userId = session?.user.id;

  useEffect(() => {
    if (!userId || Platform.OS === "web" || !Device.isDevice) return;
    let cancelled = false;

    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const save = async () => {
      const { data: expoPushToken } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
      if (cancelled) return;
      registerToken.mutate({ devoteeId: userId, expoPushToken, platform: Platform.OS as PushPlatform });
    };

    (async () => {
      await createChannels();
      if (cancelled || !(await ensurePermission()) || cancelled) return;
      await save();
    })().catch(() => {
      // No permission or no network: they just don't get pushes yet;
      // Settings shows a "Turn on notifications" banner.
    });

    // FCM/APNs can rotate the device token (app data cleared, restore…).
    const tokenSubscription = Notifications.addPushTokenListener(() => {
      save().catch(() => {});
    });

    return () => {
      cancelled = true;
      tokenSubscription.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- registerToken is a new object every render; only re-run per signed-in user
  }, [userId]);

  // A push arriving (app open or in the background) means new content:
  // refetch it now, so it is already on screen when the user looks. The
  // live-updates broadcast normally gets there first; this is the backup.
  useEffect(() => {
    if (Platform.OS === "web") return;
    const subscription = Notifications.addNotificationReceivedListener((notification) => {
      refreshForPush(queryClient, (notification.request.content.data as PushData | undefined)?.type);
    });
    return () => subscription.remove();
  }, [queryClient]);

  useEffect(() => {
    if (!ready || !lastResponse) return;
    if (lastResponse.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const responseId = lastResponse.notification.request.identifier;
    if (handledResponseId.current === responseId) return;
    handledResponseId.current = responseId;
    // So a later restart doesn't open the same screen again.
    Notifications.clearLastNotificationResponse();
    const data = (lastResponse.notification.request.content.data ?? {}) as PushData;
    refreshForPush(queryClient, data.type);
    openFromNotification(data);
  }, [ready, lastResponse, queryClient]);
}
