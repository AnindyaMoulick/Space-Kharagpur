import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";

/**
 * Where a devotee got to in each video, and which ones they have never
 * opened. Device-local, in AsyncStorage — deliberately not a table:
 *
 *   * it is not shared between devotees, so there is nothing for RLS to
 *     protect and no reason to spend a round trip on it;
 *   * it is written every few seconds while a video plays, which is a poor
 *     shape for a database and a fine one for a key-value store;
 *   * losing it costs a devotee one resume position, not any content.
 *
 * The player writes it; the cards read it, for the resume bar and the
 * unwatched tally dot.
 */

const KEY_PREFIX = "video-progress:";

export interface VideoProgress {
  /** Seconds into the video. */
  position: number;
  /** The video's length when this was written, so "finished" can be judged. */
  duration: number;
  /** Epoch ms of the last write. */
  updatedAt: number;
}

/**
 * Below this, a resume bar is a stray sliver from an accidental tap rather
 * than a place someone got to. The card renders nothing under it.
 */
export const RESUME_MIN_SECONDS = 5;

/** Within this much of the end, a video counts as watched rather than in progress. */
const FINISHED_TAIL_SECONDS = 15;

function keyFor(classId: string): string {
  return `${KEY_PREFIX}${classId}`;
}

export async function readProgress(classId: string): Promise<VideoProgress | null> {
  const raw = await AsyncStorage.getItem(keyFor(classId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as VideoProgress;
    return typeof parsed?.position === "number" ? parsed : null;
  } catch {
    // A half-written or hand-edited value is not worth crashing a list over.
    return null;
  }
}

export async function writeProgress(
  classId: string,
  position: number,
  duration: number,
): Promise<void> {
  await AsyncStorage.setItem(
    keyFor(classId),
    JSON.stringify({ position, duration, updatedAt: Date.now() } satisfies VideoProgress),
  );
}

/** How far through, 0-1. Returns 0 when there is nothing worth showing. */
export function progressFraction(progress: VideoProgress | null): number {
  if (!progress || progress.duration <= 0) return 0;
  if (progress.position < RESUME_MIN_SECONDS) return 0;
  return Math.min(1, progress.position / progress.duration);
}

/** True only for a video that has never been opened past the accidental-tap floor. */
export function isUnwatched(progress: VideoProgress | null): boolean {
  return !progress || progress.position < RESUME_MIN_SECONDS;
}

export function isFinished(progress: VideoProgress | null): boolean {
  if (!progress || progress.duration <= 0) return false;
  return progress.position >= progress.duration - FINISHED_TAIL_SECONDS;
}

/**
 * Progress for a whole list of videos in one multiGet, so a screenful of
 * cards costs one storage read rather than twenty.
 *
 * `refresh` is exposed for the screen to call when it regains focus — the
 * player writes on its own way out, and the list behind it is stale until
 * something re-reads.
 */
export function useVideoProgressMap(classIds: string[]): {
  progress: Map<string, VideoProgress>;
  refresh: () => void;
} {
  const [progress, setProgress] = useState<Map<string, VideoProgress>>(new Map());
  // Joined rather than passed as an array so the effect below doesn't re-run
  // on every render just because the caller built a new array.
  const idKey = classIds.join(",");

  const load = useCallback(async () => {
    const ids = idKey ? idKey.split(",") : [];
    if (ids.length === 0) {
      setProgress(new Map());
      return;
    }
    const entries = await AsyncStorage.multiGet(ids.map(keyFor));
    const next = new Map<string, VideoProgress>();
    for (const [key, raw] of entries) {
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as VideoProgress;
        if (typeof parsed?.position === "number") {
          next.set(key.slice(KEY_PREFIX.length), parsed);
        }
      } catch {
        // Skip the bad entry; the rest of the screen is still fine.
      }
    }
    setProgress(next);
  }, [idKey]);

  useEffect(() => {
    load();
  }, [load]);

  return { progress, refresh: load };
}
