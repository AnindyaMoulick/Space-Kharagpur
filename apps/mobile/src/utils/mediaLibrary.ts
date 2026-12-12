import * as MediaLibrary from "expo-media-library";

/**
 * Saves a local image file to the phone's gallery, asking for permission
 * first. Returns false if the user declined.
 *
 * Lives behind its own module (with a mediaLibrary.web.ts twin) because
 * expo-media-library has no web implementation since SDK 57: importing it
 * on web throws "Cannot find native module 'ExpoMediaLibraryNext'" and takes
 * the whole darshan screen down with it. Metro picks the .web.ts file for
 * web builds, so the real package is never loaded there.
 */
export async function saveImageToGallery(localUri: string): Promise<boolean> {
  const { status } = await MediaLibrary.requestPermissionsAsync();
  if (status !== "granted") return false;
  await MediaLibrary.saveToLibraryAsync(localUri);
  return true;
}
