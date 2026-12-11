import { Platform } from "react-native";
// expo-file-system's default export moved to a new File/Directory class API
// in SDK 54 — /legacy keeps the old downloadAsync/cacheDirectory shape this
// hook uses. See AGENTS.md: Expo APIs move fast, verify against the
// installed SDK's docs rather than assuming an older tutorial still applies.
import * as FileSystem from "expo-file-system/legacy";
import * as MediaLibrary from "expo-media-library";
import * as Sharing from "expo-sharing";
import { getDarshanImageSource, type Darshan } from "@space-kharagpur/api";
import { setWallpaper } from "expo-wallpaper";
import { APP_SHARE_LINK } from "../constants/darshan";
import { useToast } from "./useToast";

/** Downloads (once — cached by darshan id) the full-size image to local storage, needed for save/share/wallpaper, all of which require a local file:// URI rather than a remote URL. */
async function getLocalUri(darshan: Darshan): Promise<string> {
  const localPath = `${FileSystem.cacheDirectory}darshan-${darshan.id}.jpg`;
  const info = await FileSystem.getInfoAsync(localPath);
  if (info.exists) return localPath;
  // Drive-backed darshans come through the darshan-image edge function,
  // which needs the session header — downloadAsync forwards it.
  const source = getDarshanImageSource(darshan);
  const { uri } = await FileSystem.downloadAsync(source.uri, localPath, { headers: source.headers });
  return uri;
}

/**
 * Save-to-gallery, share, and set-as-wallpaper for the Darshan viewer's
 * action bar — one hook so all three share the same local-file-cache step
 * and the same toast. Web gets a direct-download link instead of gallery
 * save (see DarshanActionBar), and set-as-wallpaper is Android-only (see
 * modules/expo-wallpaper).
 */
export function useDarshanActions() {
  const toast = useToast();

  async function saveToGallery(darshan: Darshan) {
    if (Platform.OS === "web") return;
    try {
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== "granted") {
        toast.show("Permission needed to save photos");
        return;
      }
      const localUri = await getLocalUri(darshan);
      await MediaLibrary.saveToLibraryAsync(localUri);
      toast.show("Saved to your gallery");
    } catch {
      toast.show("Couldn't save — try again");
    }
  }

  async function share(darshan: Darshan) {
    try {
      if (Platform.OS === "web") {
        const shareData = {
          title: darshan.title ?? "Darshan",
          text: darshan.caption ?? "",
          url: APP_SHARE_LINK,
        };
        if (typeof navigator !== "undefined" && "share" in navigator) {
          await navigator.share(shareData);
        } else if (typeof window !== "undefined") {
          window.open(getDarshanImageSource(darshan).uri, "_blank");
        }
        return;
      }

      const localUri = await getLocalUri(darshan);
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        toast.show("Sharing isn't available on this device");
        return;
      }
      // expo-sharing shares the image file itself through the native share
      // sheet (handling the Android FileProvider content:// URI plumbing
      // that a plain file:// URL would fail on) — dialogTitle is the best
      // JS-only way to surface the caption, since neither platform has a
      // way to attach separate free text alongside a shared image file.
      await Sharing.shareAsync(localUri, {
        mimeType: "image/jpeg",
        dialogTitle: darshan.caption ?? darshan.title ?? "Darshan",
      });
    } catch {
      toast.show("Couldn't share — try again");
    }
  }

  async function setAsWallpaper(darshan: Darshan) {
    if (Platform.OS !== "android") return;
    try {
      const localUri = await getLocalUri(darshan);
      await setWallpaper(localUri, "both");
      toast.show("Wallpaper updated");
    } catch {
      toast.show("Couldn't set wallpaper");
    }
  }

  return { toastMessage: toast.message, saveToGallery, share, setAsWallpaper };
}
