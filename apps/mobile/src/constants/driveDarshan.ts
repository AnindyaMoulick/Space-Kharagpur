/**
 * The one place the Google Drive Darshan settings live.
 *
 * The values come from environment variables (apps/mobile/.env locally,
 * EAS environment variables for builds and updates), never from the repo:
 *
 *   EXPO_PUBLIC_DRIVE_API_KEY         Drive-only API key, restricted to the
 *                                     Android app in Google Cloud Console.
 *   EXPO_PUBLIC_DARSHAN_DRIVE_FOLDER  ID of the public "SPACE Darshan" folder.
 *   EXPO_PUBLIC_ANDROID_CERT_SHA1     A SHA-1 registered on that key. Sent
 *                                     with every request, because Google
 *                                     checks Android key restrictions against
 *                                     the X-Android-Package / X-Android-Cert
 *                                     headers.
 *
 * The folder holds one subfolder per day named YYYY-MM-DD, with photos named
 * 01.jpg, 02.jpg… inside for their order.
 */
export const DRIVE_DARSHAN = {
  apiKey: process.env.EXPO_PUBLIC_DRIVE_API_KEY ?? "",
  parentFolderId: process.env.EXPO_PUBLIC_DARSHAN_DRIVE_FOLDER ?? "",
  androidPackage: "org.spacekharagpur.app",
  androidCertSha1: (process.env.EXPO_PUBLIC_ANDROID_CERT_SHA1 ?? "").replace(/:/g, "").toUpperCase(),
} as const;

export const isDriveDarshanConfigured = Boolean(DRIVE_DARSHAN.apiKey && DRIVE_DARSHAN.parentFolderId);
