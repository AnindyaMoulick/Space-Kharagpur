import { Platform } from "react-native";
import { Image } from "expo-image";
import * as FileSystem from "expo-file-system/legacy";
import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Keeps the app's on-device cache bounded. Everything removed here is
 * re-downloaded on demand, so nothing the user sees changes: offline data
 * (the React Query snapshot in AsyncStorage, the bundled Vaishnava calendar)
 * is never touched.
 *
 * - Image cache (expo-image): iOS has no size limit by default, so give it
 *   one. Android's Glide cache stops at 250 MB on its own and can't be
 *   configured, so it's cleared once it passes IMAGE_CACHE_LIMIT.
 * - Our own temp files in the cache folder (full-size darshan downloads for
 *   save/share/wallpaper, check-in QR images) are deleted after a week.
 */
const IMAGE_CACHE_LIMIT = 150 * 1024 * 1024;
const TEMP_FILE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const CHECK_EVERY_MS = 24 * 60 * 60 * 1000;
const LAST_CHECK_KEY = "space-kharagpur-cache-trim-at";
// Glide's default disk cache folder inside the app cache directory.
const GLIDE_DIR = "image_manager_disk_cache/";

if (Platform.OS === "ios") {
  Image.configureCache({ maxDiskSize: IMAGE_CACHE_LIMIT });
}

async function folderSize(dir: string): Promise<number> {
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) return 0;
  let total = 0;
  for (const name of await FileSystem.readDirectoryAsync(dir)) {
    const file = await FileSystem.getInfoAsync(dir + name);
    if (file.exists && !file.isDirectory) total += file.size;
  }
  return total;
}

async function trimOwnTempFiles(cacheDir: string) {
  const now = Date.now();
  for (const name of await FileSystem.readDirectoryAsync(cacheDir)) {
    if (!/^darshan-.*\.jpg$|\.png$/.test(name)) continue;
    const info = await FileSystem.getInfoAsync(cacheDir + name);
    if (info.exists && !info.isDirectory && now - info.modificationTime * 1000 > TEMP_FILE_MAX_AGE_MS) {
      await FileSystem.deleteAsync(cacheDir + name, { idempotent: true });
    }
  }
}

/** Runs at most once a day; safe to call on every launch. Never throws. */
export async function trimCaches() {
  if (Platform.OS === "web") return;
  const cacheDir = FileSystem.cacheDirectory;
  if (!cacheDir) return;
  try {
    const last = Number(await AsyncStorage.getItem(LAST_CHECK_KEY));
    if (last && Date.now() - last < CHECK_EVERY_MS) return;
    await AsyncStorage.setItem(LAST_CHECK_KEY, String(Date.now()));

    await trimOwnTempFiles(cacheDir);
    if (Platform.OS === "android" && (await folderSize(cacheDir + GLIDE_DIR)) > IMAGE_CACHE_LIMIT) {
      await Image.clearDiskCache();
    }
  } catch {
    // Housekeeping only: a failure here must never affect the app.
  }
}
