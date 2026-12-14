/**
 * The playlists the Classes screen shows, in this order. Add, remove,
 * rename or reorder rows here; nothing else needs to change. Videos are
 * never listed here: each row loads straight from YouTube, so a new upload
 * shows up in the app without an app update.
 *
 * - `id`: the YouTube playlist id (the `list=` part of a playlist URL).
 *   The channel's uploads playlist is the channel id with "UC" swapped for
 *   "UU".
 * - `newestFirst`: true when YouTube already returns the playlist newest
 *   first (the uploads playlist). Otherwise the app loads the whole
 *   playlist and sorts it by date itself, so the newest class still comes
 *   first.
 *
 * Channel: SPACE Kharagpur (UClJCyoZDPyFBVbJ7irOiLMg). The channel also has
 * "Daily Darsans" (PLci1Jr7rWAzvce4GJXkQRKfH91XvqZ16C); it isn't listed
 * because those are darshan videos, not classes.
 */
export type ClassPlaylist = {
  id: string;
  title: string;
  newestFirst: boolean;
};

export const CLASS_PLAYLISTS: readonly ClassPlaylist[] = [
  { id: "UUlJCyoZDPyFBVbJ7irOiLMg", title: "All Latest Classes", newestFirst: true },
  { id: "PLci1Jr7rWAzszbg23_AIflmCBhTTTPRF2", title: "Srimad Bhagavatam", newestFirst: false },
  { id: "PLci1Jr7rWAzsYOV_0Te2RZpvM_GN6498T", title: "Bhakti Sastri", newestFirst: false },
  { id: "PLPQAzvW629m8", title: "Festival Lectures", newestFirst: false },
];

export function findClassPlaylist(id: string | undefined): ClassPlaylist | undefined {
  return CLASS_PLAYLISTS.find((p) => p.id === id);
}
