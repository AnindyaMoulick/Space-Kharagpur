import { useCallback, useState } from "react";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { getAudioPublicUrl, type AudioTrack } from "@space-kharagpur/api";

/**
 * One player shared by a whole track list — tapping a track loads it into
 * this player and plays; tapping the already-loaded track again toggles
 * play/pause; tapping a different track replaces the source. Scoped to
 * whichever screen calls this (audio/index, audio/[folderId]), so
 * playback stops on navigating away — no cross-screen background
 * playback, that's out of scope here.
 *
 * Uploaded tracks only. A YouTube-sourced track has no file in the bucket,
 * so it can't be loaded here at all — callers send those to the YouTube
 * player screen instead (see isYoutubeTrack); select() ignores them rather
 * than replacing the current source with nothing.
 */
export function useTrackPlayer() {
  const [activeTrack, setActiveTrack] = useState<AudioTrack | null>(null);
  const player = useAudioPlayer();
  const status = useAudioPlayerStatus(player);

  const select = useCallback(
    (track: AudioTrack) => {
      if (!track.storage_path) return;
      if (activeTrack?.id === track.id) {
        if (status.playing) {
          player.pause();
        } else {
          player.play();
        }
        return;
      }
      setActiveTrack(track);
      player.replace(getAudioPublicUrl(track.storage_path));
      player.play();
    },
    [activeTrack, player, status.playing],
  );

  return { activeTrack, status, select, player };
}
