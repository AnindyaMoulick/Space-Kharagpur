/**
 * Web stand-in for mediaLibrary.ts: browsers have no photo gallery to save
 * into (the darshan screen offers a download link on web instead), and the
 * real expo-media-library throws at import time on web.
 */
export async function saveImageToGallery(_localUri: string): Promise<boolean> {
  throw new Error("Saving to the gallery isn't available on web.");
}
