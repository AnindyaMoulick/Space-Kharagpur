/**
 * Route parameter standing in for "no section at all". The unsorted bucket —
 * videos the YouTube sync pulled off the channel that aren't in any mapped
 * playlist — is browsed through the same section screen as a real section,
 * and a URL can't carry null, so it travels as this sentinel instead.
 *
 * Safe as a sentinel because section ids are uuids and this isn't one.
 *
 * Categories are not here: they're declared once in CLASS_CATEGORIES
 * (packages/api/src/types.ts) so the app and the database agree on the
 * vocabulary, and adding one stays a one-line change.
 */
export const UNSORTED_SECTION_ID = "unsorted";

/**
 * The SPACE Kharagpur channel, for the read-only playlist browser at
 * classes/video/playlists.
 *
 * The sync itself does not read this — it uses YOUTUBE_CHANNEL_ID from the
 * edge function's secrets, where the API key also lives. This copy exists
 * only because the browser screen talks to YouTube from the device and so
 * needs to know which channel to ask about; it is a public channel id, the
 * same string that appears in the channel's own URL.
 */
export const YOUTUBE_CHANNEL_ID =
  process.env.EXPO_PUBLIC_YOUTUBE_CHANNEL_ID ?? "UClJCyoZDPyFBVbJ7irOiLMg";
