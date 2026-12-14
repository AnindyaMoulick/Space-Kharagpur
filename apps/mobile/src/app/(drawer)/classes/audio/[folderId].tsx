import { useMemo } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Link, Stack, router, useLocalSearchParams } from "expo-router";
import {
  isYoutubeTrack,
  useAudioFolder,
  useAudioTracks,
  useDeleteAudioTrack,
  type AudioTrack,
  useCan,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { confirmDestructive } from "../../../../utils/confirm";
import { useTrackPlayer } from "../../../../hooks/useTrackPlayer";
import { NowPlayingBar } from "../../../../components/NowPlayingBar";
import { usePullToRefresh } from "../../../../hooks/usePullToRefresh";

export default function AudioFolderScreen() {
  const refreshControl = usePullToRefresh();
  const canManage = useCan().can("manage_classes");
  const { folderId } = useLocalSearchParams<{ folderId: string }>();
  const { data: folder, isLoading: folderLoading, error: folderError } = useAudioFolder(folderId);
  const { data: tracks, isLoading: tracksLoading } = useAudioTracks();
  const deleteTrack = useDeleteAudioTrack();
  const { activeTrack, status, select, player } = useTrackPlayer();

  const folderTracks = useMemo(
    () => (tracks ?? []).filter((t) => t.folder_id === folderId),
    [tracks, folderId],
  );

  // A synced track streams from YouTube and has no file to hand expo-audio,
  // so it opens the YouTube player screen instead of playing in place.
  const openTrack = (track: AudioTrack) => {
    if (isYoutubeTrack(track)) {
      router.push({ pathname: "/classes/audio/play/[trackId]", params: { trackId: track.id } });
      return;
    }
    select(track);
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

  if (folderLoading || tracksLoading || !folder) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>{folderError ? "Couldn't load this folder." : "Loading…"}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: folder.name }} />

      {canManage ? (
        <View style={styles.adminRow}>
          <Link href={{ pathname: "/classes/audio/create", params: { folderId: folder.id } }} asChild>
            <Pressable style={StyleSheet.flatten([styles.adminChip, styles.adminChipPrimary])}>
              <Text style={[styles.adminChipText, styles.adminChipTextPrimary]}>+ Add audio</Text>
            </Pressable>
          </Link>
        </View>
      ) : null}

      <ScrollView contentContainerStyle={styles.content} refreshControl={refreshControl}>
        {folderTracks.length === 0 ? (
          <View style={styles.centered}>
            <Text style={typography.body}>No audio in this folder yet.</Text>
          </View>
        ) : (
          folderTracks.map((track) => {
            const isActive = activeTrack?.id === track.id;
            return (
              <View key={track.id} style={styles.row}>
                <Pressable
                  style={({ pressed }) => [styles.rowMain, pressed && styles.rowPressed]}
                  onPress={() => openTrack(track)}
                >
                  <Text style={styles.playIcon}>{isActive && status.playing ? "⏸" : "▶"}</Text>
                  <Text style={[styles.rowTitle, isActive && styles.rowTitleActive]}>{track.title}</Text>
                </Pressable>
                {canManage ? (
                  <Pressable
                    style={({ pressed }) => [styles.deleteButton, pressed && styles.deleteButtonPressed]}
                    onPress={() => handleDeleteTrack(track)}
                    disabled={deleteTrack.isPending && deleteTrack.variables?.id === track.id}
                  >
                    <Text style={styles.deleteButtonText}>
                      {deleteTrack.isPending && deleteTrack.variables?.id === track.id
                        ? "Deleting…"
                        : "Delete"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })
        )}
      </ScrollView>

      {activeTrack ? <NowPlayingBar track={activeTrack} player={player} status={status} /> : null}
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
  playIcon: {
    fontSize: 20,
    width: 28,
    textAlign: "center",
  },
  rowTitle: {
    ...typography.bodyMedium,
    color: colors.text,
    flex: 1,
  },
  rowTitleActive: {
    color: colors.saffron[600],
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
