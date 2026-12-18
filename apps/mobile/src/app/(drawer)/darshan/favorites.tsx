import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  useDarshanAlbums,
  useDarshanLikeCounts,
  useMyDarshanLikes,
  useToggleDarshanLike,
  type DarshanLike,
} from "@space-kharagpur/api";
import { colors, fontFamily, radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { DarshanHeader } from "../../../components/darshan/DarshanHeader";
import { DrivePhoto } from "../../../components/darshan/DrivePhoto";
import { HeartIcon } from "../../../components/darshan/DarshanIcons";
import { ZoomableView } from "../../../components/homeContent/ZoomableView";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";
import { formatDarshanDate, toDrivePhotoFromId } from "../../../utils/driveDarshan";

/**
 * Devotee's liked / favorited Google Drive Deity Darshan photos, newest first.
 * Opened from the heart icon button in the Deity Darshan header.
 */
export default function DarshanFavoritesScreen() {
  const refreshControl = usePullToRefresh();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const { data: likes = [], isLoading } = useMyDarshanLikes();
  const { data: albums = [] } = useDarshanAlbums();
  const fileIds = useMemo(() => likes.map((l) => l.drive_file_id), [likes]);
  const { data: likeCounts = {} } = useDarshanLikeCounts(fileIds);
  const toggleLike = useToggleDarshanLike();

  const [viewerItem, setViewerItem] = useState<DarshanLike | null>(null);

  const albumById = useMemo(() => new Map(albums.map((a) => [a.id, a])), [albums]);
  const cardWidth = useMemo(() => Math.floor((Math.min(width, 600) - spacing.lg * 2 - spacing.md) / 2), [width]);

  const onUnlike = (item: DarshanLike) => {
    toggleLike.mutate(
      { driveFileId: item.drive_file_id, liked: true },
      {
        onSuccess: () => {
          if (viewerItem?.drive_file_id === item.drive_file_id) setViewerItem(null);
        },
        onError: (err) => Alert.alert("Could not update", err instanceof Error ? err.message : "Please try again."),
      },
    );
  };

  return (
    <View style={styles.screen}>
      <DarshanHeader title="Favorite Darshans" showFavorites={false} />

      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      ) : likes.length === 0 ? (
        <View style={styles.centered}>
          <View style={styles.emptyBadge}>
            <HeartIcon color={colors.accent} filled={false} size={28} />
          </View>
          <Text style={styles.emptyTitle}>No favorite darshans yet</Text>
          <Text style={styles.emptySubtitle}>
            Tap the heart pill on any daily darshan or festival photo to save it here.
          </Text>
        </View>
      ) : (
        <FlatList<DarshanLike>
          data={likes}
          numColumns={2}
          keyExtractor={(item) => item.drive_file_id}
          refreshControl={refreshControl}
          contentContainerStyle={styles.grid}
          columnWrapperStyle={styles.row}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const photo = toDrivePhotoFromId(item.drive_file_id, item.photo_name);
            const album = item.album_id ? albumById.get(item.album_id) : undefined;
            const label = album?.title ?? (item.darshan_date ? formatDarshanDate(item.darshan_date) : "Deity Darshan");
            const count = likeCounts[item.drive_file_id] ?? 1;

            return (
              <Pressable
                onPress={() => setViewerItem(item)}
                accessibilityRole="imagebutton"
                accessibilityLabel={`Favorite darshan, ${label}`}
                style={({ pressed }) => [styles.card, { width: cardWidth }, pressed && styles.pressed]}
              >
                <View style={[styles.imageWrap, { height: Math.round(cardWidth * 1.1) }]}>
                  <DrivePhoto
                    photo={photo}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                    spinnerColor={colors.accent}
                    label={label}
                  />
                  <Pressable
                    onPress={() => onUnlike(item)}
                    accessibilityRole="button"
                    accessibilityLabel="Remove from favorites"
                    hitSlop={6}
                    style={styles.likePill}
                  >
                    <HeartIcon color="#FF5263" filled size={14} />
                    <Text style={styles.likeCount}>{count}</Text>
                  </Pressable>
                </View>
                <View style={styles.meta}>
                  <Text style={styles.dateText} numberOfLines={1}>
                    {label}
                  </Text>
                  {album && item.darshan_date ? (
                    <Text style={styles.subText} numberOfLines={1}>
                      {formatDarshanDate(item.darshan_date)}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            );
          }}
        />
      )}

      {/* Full-screen zoomable Drive viewer for the tapped favorite */}
      <Modal
        visible={viewerItem !== null}
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setViewerItem(null)}
      >
        {viewerItem ? (
          <View style={styles.lightbox}>
            <StatusBar style="light" />
            <ZoomableView onDismiss={() => setViewerItem(null)}>
              <DrivePhoto
                photo={toDrivePhotoFromId(viewerItem.drive_file_id, viewerItem.photo_name)}
                style={StyleSheet.absoluteFill}
                contentFit="contain"
                spinnerColor={colors.gold[400]}
              />
            </ZoomableView>
            <View style={[styles.lightboxTop, { paddingTop: insets.top + spacing.sm }]} pointerEvents="box-none">
              <Text style={styles.lightboxTitle} numberOfLines={1}>
                {(viewerItem.album_id ? albumById.get(viewerItem.album_id)?.title : null) ??
                  (viewerItem.darshan_date ? formatDarshanDate(viewerItem.darshan_date) : "Deity Darshan")}
              </Text>
              <Pressable
                onPress={() => setViewerItem(null)}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={styles.lightboxClose}
              >
                <Text style={styles.lightboxCloseText}>✕</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.sm,
  },
  emptyBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  emptyTitle: {
    ...typography.cardTitle,
    color: colors.textPrimary,
    textAlign: "center",
  },
  emptySubtitle: {
    ...typography.caption,
    color: colors.textBody,
    textAlign: "center",
    maxWidth: 260,
  },
  grid: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  row: {
    gap: spacing.md,
  },
  card: {
    borderRadius: radii.lg,
    overflow: "hidden",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    ...shadows.card,
  },
  pressed: {
    opacity: 0.9,
  },
  imageWrap: {
    backgroundColor: colors.surfaceMuted,
  },
  likePill: {
    position: "absolute",
    left: spacing.sm,
    bottom: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(22, 14, 10, 0.58)",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  likeCount: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12,
    color: "#FFFFFF",
  },
  meta: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  dateText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 12,
    color: colors.primaryDark,
  },
  subText: {
    ...typography.caption,
    fontSize: 11,
    color: colors.textBody,
  },
  lightbox: {
    flex: 1,
    backgroundColor: "#000000",
  },
  lightboxTop: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  lightboxTitle: {
    ...typography.bodyMedium,
    color: "#FFFFFF",
    flex: 1,
  },
  lightboxClose: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  lightboxCloseText: {
    color: "#FFFFFF",
    fontSize: 18,
  },
});
