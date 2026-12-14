import { useMemo } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Link, router } from "expo-router";
import {
  isYoutubeTrack,
  useAudioFolders,
  useAudioTracks,
  useDeleteAudioFolder,
  useDeleteAudioTrack,
  type AudioFolder,
  type AudioTrack,
  useCan,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { confirmDestructive } from "../../utils/confirm";
import { useTrackPlayer } from "../../hooks/useTrackPlayer";
import { NowPlayingBar } from "../NowPlayingBar";
import { usePullToRefresh } from "../../hooks/usePullToRefresh";

/**
 * The "Audio" half of the Classes screen (see ../../app/(drawer)/classes/index.tsx).
 *
 * Two kinds of track live here side by side. Uploaded ones stream from the
 * storage bucket and play inline, right in the list, with the Now Playing
 * bar at the bottom. Synced ones came from the YouTube audio playlist and
 * have no file of their own, so tapping those opens the player screen
 * instead — that's the only place a YouTube stream can play. Synced tracks
 * all sit inside the one folder mirroring that playlist.
 */
export function AudioTab() {
  const refreshControl = usePullToRefresh();
  const canManage = useCan().can("manage_classes");
  const { data: folders, isLoading: foldersLoading, error: foldersError } = useAudioFolders();
  const { data: tracks, isLoading: tracksLoading, error: tracksError } = useAudioTracks();
  const deleteFolder = useDeleteAudioFolder();
  const deleteTrack = useDeleteAudioTrack();
  const { activeTrack, status, select, player } = useTrackPlayer();

  const ungroupedTracks = useMemo(() => (tracks ?? []).filter((t) => t.folder_id === null), [tracks]);
  const trackCountByFolder = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of tracks ?? []) {
      if (t.folder_id) counts.set(t.folder_id, (counts.get(t.folder_id) ?? 0) + 1);
    }
    return counts;
  }, [tracks]);

  const handleDeleteFolder = async (folder: AudioFolder) => {
    const confirmed = await confirmDestructive(
      "Delete this folder?",
      `"${folder.name}" will be removed. Audio inside it won't be deleted — it moves to "Ungrouped".`,
    );
    if (!confirmed) return;
    deleteFolder.mutate(folder.id, {
      onError: (error) => {
        Alert.alert("Couldn't delete", error instanceof Error ? error.message : "Please try again.");
      },
    });
  };

  const handleDeleteTrack = async (track: AudioTrack) => {
    const confirmed = await confirmDestructive(
      "Delete this audio?",
      isYoutubeTrack(track)
        ? `"${track.title}" will be removed from the app for everyone, and won't come back on the next YouTube sync. The video stays on the channel.`
        : `"${track.title}" will be removed for everyone. This can't be undone.`,
    );
    if (!confirmed) return;
    deleteTrack.mutate(track, {
      onError: (error) => {
        Alert.alert("Couldn't delete", error instanceof Error ? error.message : "Please try again.");
      },
    });
  };

  const openTrack = (track: AudioTrack) => {
    if (isYoutubeTrack(track)) {
      router.push({ pathname: "/classes/audio/play/[trackId]", params: { trackId: track.id } });
      return;
    }
    select(track);
  };

  if (foldersLoading || tracksLoading) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>Loading audio…</Text>
      </View>
    );
  }

  if (foldersError || tracksError) {
    return (
      <View style={styles.centered}>
        <Text style={[typography.body, { color: colors.semantic.danger }]}>Couldn't load audio.</Text>
      </View>
    );
  }

  const isEmpty = (folders ?? []).length === 0 && ungroupedTracks.length === 0;

  return (
    <View style={styles.container}>
      {canManage ? (
        <View style={styles.adminRow}>
          <Link href="/classes/audio/create-folder" asChild>
            <Pressable style={styles.adminChip}>
              <Text style={styles.adminChipText}>+ Create folder</Text>
            </Pressable>
          </Link>
          <Link href="/classes/audio/create" asChild>
            <Pressable style={StyleSheet.flatten([styles.adminChip, styles.adminChipPrimary])}>
              <Text style={[styles.adminChipText, styles.adminChipTextPrimary]}>+ Add audio</Text>
            </Pressable>
          </Link>
        </View>
      ) : null}

      <ScrollView contentContainerStyle={styles.content} refreshControl={refreshControl}>
        {isEmpty ? (
          <View style={styles.centered}>
            <Text style={typography.body}>No audio yet.</Text>
          </View>
        ) : null}

        {(folders ?? []).length > 0 ? (
          <>
            <Text style={styles.sectionTitle}>Folders</Text>
            {(folders ?? []).map((folder) => (
              <View key={folder.id} style={styles.row}>
                <Link
                  href={{ pathname: "/classes/audio/[folderId]", params: { folderId: folder.id } }}
                  asChild
                >
                  <Pressable style={({ pressed }) => [styles.rowMain, pressed && styles.rowPressed]}>
                    <Text style={styles.folderIcon}>{folder.source === "youtube" ? "▶️" : "📁"}</Text>
                    <View style={styles.rowBody}>
                      <Text style={styles.rowTitle}>{folder.name}</Text>
                      <Text style={styles.rowSubtitle}>
                        {trackCountByFolder.get(folder.id) ?? 0} audio
                        {folder.source === "youtube" ? " · from YouTube" : ""}
                      </Text>
                    </View>
                  </Pressable>
                </Link>
                {/* No delete on the synced folder: the sync would just
                    re-create it on the next run, while its tracks stayed
                    behind as ungrouped strays. Individual synced tracks can
                    still be removed. */}
                {canManage && folder.source !== "youtube" ? (
                  <Pressable
                    style={({ pressed }) => [styles.deleteButton, pressed && styles.deleteButtonPressed]}
                    onPress={() => handleDeleteFolder(folder)}
                    disabled={deleteFolder.isPending}
                  >
                    <Text style={styles.deleteButtonText}>
                      {deleteFolder.isPending && deleteFolder.variables === folder.id
                        ? "Deleting…"
                        : "Delete"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </>
        ) : null}

        {ungroupedTracks.length > 0 ? (
          <>
            <Text style={styles.sectionTitle}>Audio</Text>
            {ungroupedTracks.map((track) => (
              <TrackRow
                key={track.id}
                track={track}
                isActive={activeTrack?.id === track.id}
                isPlaying={activeTrack?.id === track.id && status.playing}
                onPress={() => openTrack(track)}
                canManage={canManage}
                onDelete={() => handleDeleteTrack(track)}
                isDeleting={deleteTrack.isPending && deleteTrack.variables?.id === track.id}
              />
            ))}
          </>
        ) : null}
      </ScrollView>

      {activeTrack ? <NowPlayingBar track={activeTrack} player={player} status={status} /> : null}
    </View>
  );
}

function TrackRow({
  track,
  isActive,
  isPlaying,
  onPress,
  canManage,
  onDelete,
  isDeleting,
}: {
  track: AudioTrack;
  isActive: boolean;
  isPlaying: boolean;
  onPress: () => void;
  canManage: boolean;
  onDelete: () => void;
  isDeleting: boolean;
}) {
  return (
    <View style={styles.row}>
      <Pressable
        style={({ pressed }) => [styles.rowMain, pressed && styles.rowPressed]}
        onPress={onPress}
      >
        <Text style={styles.folderIcon}>{isPlaying ? "⏸" : "▶"}</Text>
        <View style={styles.rowBody}>
          <Text style={[styles.rowTitle, isActive && styles.rowTitleActive]}>{track.title}</Text>
          {isYoutubeTrack(track) ? <Text style={styles.rowSubtitle}>From YouTube</Text> : null}
        </View>
      </Pressable>
      {canManage ? (
        <Pressable
          style={({ pressed }) => [styles.deleteButton, pressed && styles.deleteButtonPressed]}
          onPress={onDelete}
          disabled={isDeleting}
        >
          <Text style={styles.deleteButtonText}>{isDeleting ? "Deleting…" : "Delete"}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.neutral[50],
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  adminRow: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral[200],
    backgroundColor: colors.neutral[0],
  },
  adminChip: {
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.neutral[100],
  },
  adminChipPrimary: {
    backgroundColor: colors.saffron[500],
  },
  adminChipText: {
    ...typography.label,
    color: colors.neutral[600],
  },
  adminChipTextPrimary: {
    color: colors.neutral[0],
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.huge,
  },
  sectionTitle: {
    ...typography.label,
    color: colors.neutral[500],
    marginTop: spacing.sm,
    marginBottom: -spacing.xs,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.neutral[0],
    borderRadius: radii.md,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  rowMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    padding: spacing.md,
    gap: spacing.md,
  },
  rowPressed: {
    backgroundColor: colors.neutral[100],
  },
  folderIcon: {
    fontSize: 20,
    width: 28,
    textAlign: "center",
  },
  rowBody: {
    flex: 1,
  },
  rowTitle: {
    ...typography.bodyMedium,
    color: colors.text,
  },
  rowTitleActive: {
    color: colors.saffron[600],
  },
  rowSubtitle: {
    ...typography.caption,
    color: colors.neutral[500],
    marginTop: spacing.xs,
  },
  deleteButton: {
    alignSelf: "center",
    marginRight: spacing.md,
    backgroundColor: "rgba(224, 30, 55, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(224, 30, 55, 0.3)",
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  deleteButtonPressed: {
    backgroundColor: "rgba(224, 30, 55, 0.12)",
    borderColor: colors.semantic.danger,
  },
  deleteButtonText: {
    ...typography.label,
    color: colors.semantic.danger,
  },
});
