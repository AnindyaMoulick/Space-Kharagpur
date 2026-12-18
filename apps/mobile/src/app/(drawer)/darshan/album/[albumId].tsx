import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  useCan,
  useDarshanAlbums,
  useDarshanLikeCounts,
  useDeleteDarshanAlbum,
  useMyDarshanLikes,
  useToggleDarshanLike,
} from "@space-kharagpur/api";
import { colors, fontFamily, radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { DarshanHeader } from "../../../../components/darshan/DarshanHeader";
import { DarshanGalleryCard, type GalleryPhotoItem } from "../../../../components/darshan/DarshanGalleryCard";
import { DrivePhoto } from "../../../../components/darshan/DrivePhoto";
import { EditIcon, HeartIcon, TrashIcon } from "../../../../components/darshan/DarshanIcons";
import { useDriveFolderPhotos } from "../../../../hooks/useDriveDarshan";
import { usePullToRefresh } from "../../../../hooks/usePullToRefresh";
import { formatDarshanLongDate } from "../../../../utils/driveDarshan";
import { confirmDestructive } from "../../../../utils/confirm";

/**
 * Full Festival / Featured Album gallery screen backed by a Google Drive folder.
 * Opened from "See More →" on a Featured Album card or from the Festival picker.
 */
export default function DarshanAlbumScreen() {
  const refreshControl = usePullToRefresh();
  const { width } = useWindowDimensions();
  const { albumId } = useLocalSearchParams<{ albumId: string }>();
  const canManage = useCan().can("manage_darshan");

  const { data: albums = [], isLoading: isAlbumsLoading } = useDarshanAlbums();
  const album = useMemo(() => albums.find((a) => a.id === albumId) ?? null, [albums, albumId]);
  const { data: photos = [], isLoading: isPhotosLoading } = useDriveFolderPhotos(album?.drive_folder_id);

  const fileIds = useMemo(() => photos.map((p) => p.id), [photos]);
  const { data: likeCounts = {} } = useDarshanLikeCounts(fileIds);
  const { data: myLikes = [] } = useMyDarshanLikes();
  const toggleLike = useToggleDarshanLike();
  const deleteAlbum = useDeleteDarshanAlbum();

  const [selectedIndex, setSelectedIndex] = useState(0);
  const likedSet = useMemo(() => new Set(myLikes.map((l) => l.drive_file_id)), [myLikes]);

  const galleryItems: GalleryPhotoItem[] = useMemo(
    () =>
      photos.map((photo) => ({
        id: photo.id,
        photo,
        likesCount: likeCounts[photo.id] ?? 0,
        liked: likedSet.has(photo.id),
      })),
    [photos, likeCounts, likedSet],
  );

  const thumbSize = useMemo(() => Math.floor((Math.min(width, 600) - spacing.lg * 2 - spacing.sm * 2) / 3), [width]);

  const handleToggleLike = (item: GalleryPhotoItem) => {
    toggleLike.mutate(
      {
        driveFileId: item.id,
        liked: item.liked,
        darshanDate: album?.festival_date ?? null,
        albumId: album?.id ?? null,
        photoName: item.photo.name,
      },
      {
        onError: (err) => Alert.alert("Could not update like", err instanceof Error ? err.message : "Please try again."),
      },
    );
  };

  const handleOpenInDrive = () => {
    if (!album?.drive_folder_id) return;
    Linking.openURL(`https://drive.google.com/drive/folders/${encodeURIComponent(album.drive_folder_id)}`).catch(() =>
      Alert.alert("Could not open Google Drive"),
    );
  };

  const handleEditAlbum = () => {
    if (!album) return;
    router.push({ pathname: "/darshan/album-edit", params: { id: album.id } });
  };

  const handleDeleteAlbum = async () => {
    if (!album) return;
    const ok = await confirmDestructive(
      `Remove "${album.title}"?`,
      "This removes the album from the app. Your photos in Google Drive will not be deleted.",
      "Remove Album",
    );
    if (!ok) return;
    deleteAlbum.mutate(album, {
      onSuccess: () => router.back(),
      onError: (err) => Alert.alert("Could not remove album", err instanceof Error ? err.message : "Please try again."),
    });
  };

  if (isAlbumsLoading && !album) {
    return (
      <View style={styles.screen}>
        <DarshanHeader title="Festival Album" />
        <View style={styles.centered}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      </View>
    );
  }

  if (!album) {
    return (
      <View style={styles.screen}>
        <DarshanHeader title="Festival Album" />
        <View style={styles.centered}>
          <Text style={styles.notFoundTitle}>Album not found</Text>
          <Text style={styles.notFoundText}>This festival album may have been removed.</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <DarshanHeader title={album.title} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={refreshControl}
        showsVerticalScrollIndicator={false}
      >
        {/* Album Meta Header */}
        <View style={styles.metaBlock}>
          <View style={styles.metaTopRow}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{album.badge_label || "Deity Darshan"}</Text>
            </View>
            {album.festival_date ? (
              <Text style={styles.dateLabel}>{formatDarshanLongDate(album.festival_date)}</Text>
            ) : null}
          </View>
          {album.description ? <Text style={styles.description}>{album.description}</Text> : null}
        </View>

        {/* Admin controls */}
        {canManage ? (
          <View style={styles.adminBar}>
            <Pressable
              onPress={handleOpenInDrive}
              accessibilityRole="button"
              style={({ pressed }) => [styles.adminPrimaryBtn, pressed && styles.pressed]}
            >
              <Text style={styles.adminPrimaryText}>Open Drive Folder</Text>
            </Pressable>
            <Pressable
              onPress={handleEditAlbum}
              accessibilityRole="button"
              style={({ pressed }) => [styles.adminSecondaryBtn, pressed && styles.pressed]}
            >
              <EditIcon color={colors.primaryDark} size={14} />
              <Text style={styles.adminSecondaryText}>Edit</Text>
            </Pressable>
            <Pressable
              onPress={handleDeleteAlbum}
              accessibilityRole="button"
              accessibilityLabel="Remove album"
              style={({ pressed }) => [styles.adminDangerBtn, pressed && styles.pressed]}
            >
              <TrashIcon color={colors.semantic.danger} size={15} />
            </Pressable>
          </View>
        ) : null}

        {/* Swipeable Hero Gallery */}
        <DarshanGalleryCard
          items={galleryItems}
          isLoading={isPhotosLoading}
          initialIndex={selectedIndex}
          emptyTitle="No photos in this Drive folder yet"
          emptySubtitle="Upload photos into the linked Google Drive folder to see them here."
          onToggleLike={handleToggleLike}
          onAdminAction={canManage ? handleOpenInDrive : undefined}
          adminActionLabel="Open Google Drive Folder"
        />

        {/* All Photos Thumbnail Grid */}
        {photos.length > 1 ? (
          <View style={styles.gridSection}>
            <Text style={styles.gridTitle}>All Photos ({photos.length})</Text>
            <View style={styles.grid}>
              {photos.map((photo, idx) => {
                const liked = likedSet.has(photo.id);
                const count = likeCounts[photo.id] ?? 0;
                return (
                  <Pressable
                    key={photo.id}
                    onPress={() => setSelectedIndex(idx)}
                    accessibilityRole="imagebutton"
                    accessibilityLabel={`Select photo ${idx + 1} of ${photos.length}`}
                    style={({ pressed }) => [
                      styles.thumbCard,
                      { width: thumbSize, height: thumbSize },
                      idx === selectedIndex && styles.thumbCardActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <DrivePhoto
                      photo={photo}
                      style={StyleSheet.absoluteFill}
                      contentFit="cover"
                      spinnerColor={colors.accent}
                    />
                    <View style={styles.thumbLike}>
                      <HeartIcon color={liked ? "#FF5263" : "#FFFFFF"} filled={liked} size={11} />
                      <Text style={styles.thumbLikeText}>{count}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingTop: spacing.xs,
    paddingBottom: spacing.xxl + spacing.md,
    gap: spacing.md,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.xs,
  },
  notFoundTitle: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  notFoundText: {
    ...typography.caption,
    color: colors.textBody,
  },
  metaBlock: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  metaTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  badge: {
    backgroundColor: "#FBF0C9",
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.gold[200],
  },
  badgeText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12,
    color: "#2B1B0E",
  },
  dateLabel: {
    fontFamily: fontFamily.medium,
    fontSize: 14,
    color: colors.primaryDark,
  },
  description: {
    ...typography.body,
    fontSize: 14,
    lineHeight: 21,
    color: colors.textBody,
    textAlign: "center",
  },
  adminBar: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  adminPrimaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.accent,
    minHeight: 40,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    ...shadows.card,
  },
  adminPrimaryText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 13,
    color: "#FFFFFF",
  },
  adminSecondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.surface,
    minHeight: 40,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    paddingHorizontal: spacing.md,
  },
  adminSecondaryText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 13,
    color: colors.primaryDark,
  },
  adminDangerBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: {
    opacity: 0.8,
  },
  gridSection: {
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xs,
    gap: spacing.sm + 2,
  },
  gridTitle: {
    ...typography.sectionHeader,
    fontSize: 20,
    lineHeight: 26,
    color: colors.textPrimary,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  thumbCard: {
    borderRadius: radii.md,
    overflow: "hidden",
    backgroundColor: colors.surfaceMuted,
    borderWidth: 2,
    borderColor: "transparent",
  },
  thumbCardActive: {
    borderColor: colors.accent,
  },
  thumbLike: {
    position: "absolute",
    left: 5,
    bottom: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "rgba(22, 14, 10, 0.56)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.full,
  },
  thumbLikeText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 10,
    color: "#FFFFFF",
  },
});
