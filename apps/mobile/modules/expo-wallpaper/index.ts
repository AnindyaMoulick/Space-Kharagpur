import { Platform } from "react-native";
import ExpoWallpaperModule from "./src/ExpoWallpaperModule";

export type WallpaperTarget = "home" | "lock" | "both";

/**
 * Sets the Android device wallpaper from a local (file://) image URI —
 * download the Darshan image to local storage first (see
 * useSaveOrShareDarshan in apps/mobile/src/hooks/) before calling this,
 * it does not accept a remote https:// URL.
 *
 * Android only. Throws on iOS/web, and on an Android build that hasn't
 * gone through a native rebuild since this module was added (Expo Go
 * can never have it — it ships no custom native code) — callers should
 * hide the "Set as wallpaper" button on those cases rather than relying
 * on this throw (see DarshanActionBar), this is a defensive backstop,
 * not the UI gate.
 */
export async function setWallpaper(localFileUri: string, target: WallpaperTarget = "both"): Promise<void> {
  if (Platform.OS !== "android") {
    throw new Error("setWallpaper is only supported on Android.");
  }
  if (!ExpoWallpaperModule) {
    throw new Error(
      "The ExpoWallpaper native module isn't available — rebuild the dev client (npx expo prebuild && " +
        "npx expo run:android) after adding this module, Expo Go can't load it.",
    );
  }
  await ExpoWallpaperModule.setWallpaper(localFileUri, target);
}
