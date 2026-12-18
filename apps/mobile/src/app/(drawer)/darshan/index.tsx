import { useMemo, useState } from "react";
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  istToday,
  useCan,
  useDarshanAlbums,
  useDarshanDailyLink,
  useDarshanDailyLinks,
  useDarshanLikeCounts,
  useMyDarshanLikes,
  useToggleDarshanLike,
  type DarshanAlbum,
} from "@space-kharagpur/api";
import { colors, fontFamily, radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { DarshanHeader } from "../../../components/darshan/DarshanHeader";
import { DarshanGalleryCard, type GalleryPhotoItem } from "../../../components/darshan/DarshanGalleryCard";
import { DarshanDatePicker } from "../../../components/darshan/DarshanDatePicker";
import { DarshanFestivalPicker } from "../../../components/darshan/DarshanFestivalPicker";
import { FeaturedAlbumCard } from "../../../components/darshan/FeaturedAlbumCard";
import { PlusIcon } from "../../../components/darshan/DarshanIcons";
import {
  useDriveDarshanByDate,
  useDriveDarshanDates,
  useDriveFolderPhotos,
} from "../../../hooks/useDriveDarshan";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";
import { formatDarshanLongDate } from "../../../utils/driveDarshan";

type SelectorTab = "date" | "festival";

/**
 * Deity Darshan screen (100% Google Drive photo storage):
 *  1. Clean top bar: Back, "Deity Darshan", Favorites heart, Profile icon.
 *  2. Centered subtitle: "Darshan Gallery - [DD Month YYYY]" (defaults to today).
 *  3. Swipeable rounded main gallery card with semi-transparent like pill overlay.
 *  4. Two-tab switcher: "Select a date" & "Select festival" with terracotta underline.
 *  5. Date dropdown (DD/MM/YYYY) or Festival dropdown.
 *  6. "Featured Albums" horizontal portrait carousel with "See More →".
 */
export default function DeityDarshanScreen() {
  const refreshControl = usePullToRefresh();
  const { date: paramDate, start: paramStart } = useLocalSearchParams<{ date?: string; start?: string }>();
  const canManage = useCan().can("manage_darshan");

  const today = istToday();
  const initialDate = paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate) ? paramDate : today;
  const initialIndex = Math.max(0, Number(paramStart) || 0);

  const [activeTab, setActiveTab] = useState<SelectorTab>("date");
  const [selectedDate, setSelectedDate] = useState<string>(initialDate);
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);

  // Sync if opened with a new date param (e.g. from home screen carousel).
  const [seenParamDate, setSeenParamDate] = useState(paramDate);
  if (paramDate !== seenParamDate) {
    setSeenParamDate(paramDate);
    if (paramDate && /^\d{4}-\d{2}-\d{2}$/.test(paramDate)) {
      setSelectedDate(paramDate);
      setActiveTab("date");
    }
  }

  // Optional daily folder links + auto-discovered YYYY-MM-DD folders in Google Drive.
  const { data: dailyLink } = useDarshanDailyLink(selectedDate);
  const { data: dailyLinks = [] } = useDarshanDailyLinks();
  const { data: driveDates = [] } = useDriveDarshanDates();
  const { data: driveDay, isLoading: isDateLoading } = useDriveDarshanByDate(
    selectedDate,
    dailyLink?.drive_folder_id ?? null,
    activeTab === "date",
  );

  // Festival / Featured albums (metadata in Postgres, photos in Google Drive).
  const { data: albums = [], isLoading: isAlbumsLoading } = useDarshanAlbums();
  const effectiveAlbumId = selectedAlbumId ?? (activeTab === "festival" ? (albums[0]?.id ?? null) : null);
  const selectedAlbum = useMemo(
    () => albums.find((a) => a.id === effectiveAlbumId) ?? null,
    [albums, effectiveAlbumId],
  );
  const { data: albumPhotos = [], isLoading: isAlbumPhotosLoading } = useDriveFolderPhotos(
    selectedAlbum?.drive_folder_id,
    activeTab === "festival" && Boolean(selectedAlbum?.drive_folder_id),
  );

  // Likes & global like counts for the currently visible Drive photos.
  const currentDrivePhotos = useMemo(
    () => (activeTab === "festival" ? albumPhotos : (driveDay?.photos ?? [])),
    [activeTab, albumPhotos, driveDay],
  );
  const visibleFileIds = useMemo(() => currentDrivePhotos.map((p) => p.id), [currentDrivePhotos]);
  const { data: likeCounts = {} } = useDarshanLikeCounts(visibleFileIds);
  const { data: myLikes = [] } = useMyDarshanLikes();
  const toggleLike = useToggleDarshanLike();

  const likedSet = useMemo(() => new Set(myLikes.map((l) => l.drive_file_id)), [myLikes]);

  const availableDates = useMemo(() => {
    const merged = new Set<string>([
      ...driveDates,
      ...dailyLinks.map((l) => l.darshan_date),
    ]);
    return Array.from(merged).sort((a, b) => b.localeCompare(a));
  }, [driveDates, dailyLinks]);

  const featuredAlbums = useMemo(() => {
    const featured = albums.filter((a) => a.is_featured);
    return featured.length > 0 ? featured : albums;
  }, [albums]);

  const galleryItems: GalleryPhotoItem[] = useMemo(
    () =>
      currentDrivePhotos.map((photo) => {
        const liked = likedSet.has(photo.id);
        return {
          id: photo.id,
          photo,
          title: activeTab === "date" ? dailyLink?.title ?? null : null,
          caption: activeTab === "date" ? dailyLink?.caption ?? null : null,
          likesCount: likeCounts[photo.id] ?? 0,
          liked,
        };
      }),
    [currentDrivePhotos, likedSet, likeCounts, activeTab, dailyLink],
  );

  const isGalleryLoading =
    activeTab === "festival"
      ? isAlbumsLoading || isAlbumPhotosLoading
      : isDateLoading;

  const subtitle =
    activeTab === "date"
      ? `Darshan Gallery - ${formatDarshanLongDate(selectedDate)}`
      : selectedAlbum
        ? `Darshan Gallery - ${selectedAlbum.title}`
        : "Darshan Gallery - Festival Albums";

  const handleToggleLike = (item: GalleryPhotoItem) => {
    toggleLike.mutate(
      {
        driveFileId: item.id,
        liked: item.liked,
        darshanDate: activeTab === "date" ? selectedDate : (selectedAlbum?.festival_date ?? null),
        albumId: activeTab === "festival" ? (selectedAlbum?.id ?? null) : null,
        photoName: item.photo.name,
      },
      {
        onError: (err) => {
          Alert.alert("Could not update like", err instanceof Error ? err.message : "Please try again.");
        },
      },
    );
  };

  const handleSelectAlbum = (album: DarshanAlbum) => {
    setSelectedAlbumId(album.id);
    setActiveTab("festival");
  };

  const handleOpenAlbum = (album: DarshanAlbum) => {
    router.push({ pathname: "/darshan/album/[albumId]", params: { albumId: album.id } });
  };

  const handleAdminLinkDaily = () => {
    router.push({ pathname: "/darshan/upload", params: { date: selectedDate } });
  };

  return (
    <View style={styles.screen}>
      <DarshanHeader title="Deity Darshan" />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={refreshControl}
        showsVerticalScrollIndicator={false}
      >
        {/* Centered Subtitle: Darshan Gallery - [DD Month YYYY] */}
        <Text style={styles.subtitle}>{subtitle}</Text>

        {/* Main Gallery Card */}
        <DarshanGalleryCard
          items={galleryItems}
          isLoading={isGalleryLoading}
          initialIndex={activeTab === "date" && selectedDate === initialDate ? initialIndex : 0}
          emptyTitle={
            activeTab === "festival"
              ? selectedAlbum
                ? `No photos in ${selectedAlbum.title} yet`
                : "No festival albums yet"
              : "No darshan uploaded for this date"
          }
          emptySubtitle={
            activeTab === "festival"
              ? "Add photos to this album's Google Drive folder or pick another festival."
              : "Pick another date below or explore Featured Albums."
          }
          onToggleLike={handleToggleLike}
          onAdminAction={
            canManage
              ? activeTab === "festival"
                ? () => router.push("/darshan/album-edit")
                : handleAdminLinkDaily
              : undefined
          }
          adminActionLabel={activeTab === "festival" ? "+ New Festival Album" : "+ Link Drive Folder"}
        />

        {/* Two-Tab Switcher: "Select a date" & "Select festival" */}
        <View style={styles.tabsSection}>
          <View style={styles.tabBar} accessibilityRole="tablist">
            <Pressable
              onPress={() => setActiveTab("date")}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === "date" }}
              style={styles.tabItem}
            >
              <Text style={[styles.tabLabel, activeTab === "date" && styles.tabLabelActive]}>Select a date</Text>
              <View style={[styles.tabUnderline, activeTab === "date" && styles.tabUnderlineActive]} />
            </Pressable>

            <Pressable
              onPress={() => {
                setActiveTab("festival");
                if (!selectedAlbumId && albums[0]) setSelectedAlbumId(albums[0].id);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === "festival" }}
              style={styles.tabItem}
            >
              <Text style={[styles.tabLabel, activeTab === "festival" && styles.tabLabelActive]}>Select festival</Text>
              <View style={[styles.tabUnderline, activeTab === "festival" && styles.tabUnderlineActive]} />
            </Pressable>
          </View>

          <View style={styles.selectorBody}>
            {activeTab === "date" ? (
              <DarshanDatePicker
                value={selectedDate}
                onChange={setSelectedDate}
                availableDates={availableDates}
              />
            ) : (
              <DarshanFestivalPicker
                albums={albums}
                selectedAlbumId={effectiveAlbumId}
                onSelect={handleSelectAlbum}
                onOpenFullAlbum={handleOpenAlbum}
              />
            )}
          </View>
        </View>

        {/* Admin quick controls (manage_darshan RBAC — links Google Drive folders only) */}
        {canManage ? (
          <View style={styles.adminBar}>
            <Pressable
              onPress={handleAdminLinkDaily}
              accessibilityRole="button"
              style={({ pressed }) => [styles.adminPrimaryBtn, pressed && styles.pressed]}
            >
              <PlusIcon color="#FFFFFF" size={15} />
              <Text style={styles.adminPrimaryText}>Daily Drive Link</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push("/darshan/album-edit")}
              accessibilityRole="button"
              style={({ pressed }) => [styles.adminSecondaryBtn, pressed && styles.pressed]}
            >
              <PlusIcon color={colors.accent} size={15} />
              <Text style={styles.adminSecondaryText}>New Album</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Featured Albums Horizontal Carousel */}
        <View style={styles.featuredSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Featured Albums</Text>
            {featuredAlbums.length > 0 ? (
              <Text style={styles.albumCountLabel}>
                {featuredAlbums.length} {featuredAlbums.length === 1 ? "album" : "albums"}
              </Text>
            ) : null}
          </View>

          {featuredAlbums.length === 0 ? (
            <View style={styles.emptyAlbumsCard}>
              <Text style={styles.emptyAlbumsTitle}>Festival albums coming soon</Text>
              <Text style={styles.emptyAlbumsText}>
                Special festival darshan albums like Radhastami, Gaur Purnima, Sharad Poornima, and Janmashtami will
                appear here from Google Drive.
              </Text>
              {canManage ? (
                <Pressable
                  onPress={() => router.push("/darshan/album-edit")}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.emptyAlbumCta, pressed && styles.pressed]}
                >
                  <Text style={styles.emptyAlbumCtaText}>+ Link Festival Album</Text>
                </Pressable>
              ) : null}
            </View>
          ) : (
            <FlatList<DarshanAlbum>
              data={featuredAlbums}
              horizontal
              showsHorizontalScrollIndicator={false}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.featuredList}
              renderItem={({ item }) => (
                <FeaturedAlbumCard album={item} onPress={() => handleOpenAlbum(item)} />
              )}
            />
          )}
        </View>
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
  },
  subtitle: {
    fontFamily: fontFamily.semiBold,
    fontSize: 15,
    lineHeight: 22,
    color: colors.primaryDark,
    textAlign: "center",
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  tabsSection: {
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  tabBar: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral[200],
  },
  tabItem: {
    flex: 1,
    alignItems: "center",
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  tabLabel: {
    fontFamily: fontFamily.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.textMuted,
  },
  tabLabelActive: {
    fontFamily: fontFamily.bold,
    color: colors.textPrimary,
  },
  tabUnderline: {
    height: 3,
    width: "72%",
    borderRadius: 2,
    backgroundColor: "transparent",
  },
  tabUnderlineActive: {
    backgroundColor: colors.accent,
  },
  selectorBody: {
    marginTop: spacing.md + 2,
  },
  adminBar: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md + 2,
  },
  adminPrimaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.accent,
    minHeight: 42,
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
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.surface,
    minHeight: 42,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.accent,
    paddingHorizontal: spacing.md,
  },
  adminSecondaryText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 13,
    color: colors.accent,
  },
  pressed: {
    opacity: 0.8,
  },
  featuredSection: {
    marginTop: spacing.xl,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    ...typography.sectionHeader,
    fontSize: 23,
    lineHeight: 29,
    color: colors.textPrimary,
  },
  albumCountLabel: {
    ...typography.caption,
    color: colors.textBody,
  },
  featuredList: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xs,
  },
  emptyAlbumsCard: {
    marginHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.lg,
    alignItems: "center",
    gap: spacing.xs + 2,
    ...shadows.card,
  },
  emptyAlbumsTitle: {
    ...typography.cardTitle,
    color: colors.textPrimary,
    textAlign: "center",
  },
  emptyAlbumsText: {
    ...typography.caption,
    color: colors.textBody,
    textAlign: "center",
  },
  emptyAlbumCta: {
    marginTop: spacing.xs,
    backgroundColor: colors.accentSoft,
    paddingHorizontal: spacing.md + 2,
    paddingVertical: spacing.sm,
    borderRadius: radii.full,
  },
  emptyAlbumCtaText: {
    fontFamily: fontFamily.semiBold,
    fontSize: 13,
    color: colors.accent,
  },
});
