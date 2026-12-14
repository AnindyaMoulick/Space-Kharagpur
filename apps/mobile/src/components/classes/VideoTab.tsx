import { useMemo, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { Link, router } from "expo-router";
import {
  CLASS_CATEGORIES,
  classCategoryLabel,
  useClassSearch,
  useClassSectionOverview,
  useClassSections,
  useProfile,
  useSetClassNotificationsEnabled,
  useSyncYoutube,
  useYoutubeSyncState,
  youtubeThumbnailUrl,
  type ClassSection,
  useCan,
} from "@space-kharagpur/api";
import { radii, spacing, videoColors, videoTypography } from "@space-kharagpur/ui";
import { UNSORTED_SECTION_ID } from "../../constants/classes";
import { ToastBanner } from "../ToastBanner";
import { useToast } from "../../hooks/useToast";
import { VideoCard } from "./VideoCard";
import { useVideoProgressMap } from "../../utils/videoProgress";
import { formatPublishedAt } from "../../utils/videoFormat";
import { usePullToRefresh } from "../../hooks/usePullToRefresh";

/**
 * The "Videos" half of the Classes screen (see ../../app/(drawer)/classes/index.tsx).
 * A component rather than its own route, because the two halves are
 * switched by a segmented control at the top of one screen — pushing a
 * route per tab would put a back arrow between Videos and Audio.
 *
 * This screen is the browse index only: categories, and the sections inside
 * them. The videos themselves live one tap away, on the section screen,
 * which pages through them — so opening Classes costs two small queries no
 * matter how many thousands of videos the channel eventually holds.
 *
 * Sections filled by a YouTube playlist and sections an admin curates by
 * hand look and behave identically here; so do the videos inside them.
 *
 * It sits on the app's own peach canvas, same as the Audio tab beside it.
 * What is particular to this side is the typography — condensed display
 * headers, and every number in a mono face (see videoTypography) — not the
 * colours.
 */
export function VideoTab() {
  const refreshControl = usePullToRefresh();
  const { devotee } = useProfile();
  const canManage = useCan().can("manage_classes");
  const setClassNotifications = useSetClassNotificationsEnabled();
  const { data: sections, isLoading, error } = useClassSections();
  const { data: overview } = useClassSectionOverview();
  const toast = useToast();
  const sync = useSyncYoutube();
  const { data: syncState } = useYoutubeSyncState();

  // How current the channel copy is. Shown to everyone, not just admins:
  // with no cron and no sync on screen open, "what you are looking at is
  // three weeks old" is a fact about the content, not an admin detail.
  const lastSynced = formatPublishedAt(syncState?.last_success_at ?? null);
  const syncFailed = syncState?.last_status === "error";

  // Search is a third query path on a screen that otherwise costs two small
  // ones — but it only runs once someone types, and an empty box is the
  // browse screen rather than a search for everything.
  const [query, setQuery] = useState("");
  const isSearching = query.trim().length > 0;
  const search = useClassSearch(query);
  const results = search.data ?? [];
  const resultIds = useMemo(() => results.map((item) => item.id), [results]);
  const { progress } = useVideoProgressMap(resultIds);

  // An admin tap is the only thing that pulls the channel, so it always gets
  // an answer — "nothing new" included. Silence after a deliberate tap is
  // indistinguishable from a failure.
  const runSync = () => {
    sync.mutate(undefined, {
      onSuccess: (result) => {
        const added = result?.videos_added ?? 0;
        const updated = result?.videos_updated ?? 0;
        const audio = result?.audio_added ?? 0;
        const removed = result?.videos_removed ?? 0;
        const newSections = result?.sections_added ?? 0;
        if (result?.skipped) {
          toast.show("Synced a moment ago — try again shortly.");
          return;
        }
        // A refused removal diff outranks the counts: it means the run saw
        // something it didn't believe, and the admin should know that.
        if (result?.reconciliation_skipped) {
          toast.show(result.reconciliation_skipped);
          return;
        }
        if (added === 0 && updated === 0 && audio === 0 && removed === 0 && newSections === 0) {
          toast.show("Up to date — nothing new on the channel.");
          return;
        }
        const parts: string[] = [];
        // Sections first: a playlist appearing as a whole new heading is
        // the bigger change, and it explains where the videos went.
        if (newSections > 0) {
          parts.push(`${newSections} new playlist${newSections === 1 ? "" : "s"}`);
        }
        if (added > 0) parts.push(`${added} new video${added === 1 ? "" : "s"}`);
        if (updated > 0) parts.push(`${updated} updated`);
        if (removed > 0) parts.push(`${removed} gone from the channel`);
        if (audio > 0) parts.push(`${audio} new audio track${audio === 1 ? "" : "s"}`);
        toast.show(parts.join(" · "));
      },
      onError: (syncError) => {
        toast.show(syncError instanceof Error ? syncError.message : "The sync failed.");
      },
    });
  };

  // section id -> its row from class_section_overview(); the null key is the
  // unsorted bucket (synced videos not in any mapped playlist yet).
  const counts = useMemo(() => {
    const bySection = new Map<string | null, { count: number; latestYoutubeId: string | null }>();
    for (const row of overview ?? []) {
      bySection.set(row.section_id, {
        count: Number(row.video_count),
        latestYoutubeId: row.latest_youtube_id,
      });
    }
    return bySection;
  }, [overview]);

  // Known categories first, in the order they're declared, then any category
  // this build doesn't know about — so a category added to the database by a
  // newer build still shows up rather than hiding its sections.
  const categories = useMemo(() => {
    const known = CLASS_CATEGORIES.map((category) => category.key as string);
    const extra = Array.from(new Set((sections ?? []).map((section) => section.category))).filter(
      (key) => !known.includes(key),
    );
    return [...known, ...extra];
  }, [sections]);

  const sectionsByCategory = useMemo(() => {
    const grouped = new Map<string, ClassSection[]>();
    for (const section of sections ?? []) {
      const list = grouped.get(section.category) ?? [];
      list.push(section);
      grouped.set(section.category, list);
    }
    return grouped;
  }, [sections]);

  const unsorted = counts.get(null);

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <Text style={styles.note}>Loading classes…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={[styles.note, styles.noteError]}>Couldn't load classes.</Text>
      </View>
    );
  }

  const hasAnything = (sections ?? []).length > 0 || (unsorted?.count ?? 0) > 0;

  return (
    <View style={styles.container}>
      {/* Admin-only, matching the Audio tab: devotees browse and watch, they
          don't add. The database agrees — classes_insert and every
          class_sections write policy are is_admin(). */}
      {canManage ? (
        <View style={styles.adminRow}>
          <Link href="/classes/video/sections" asChild>
            <Pressable style={styles.adminChip} accessibilityRole="button">
              <Text style={styles.adminChipText}>+ SECTION</Text>
            </Pressable>
          </Link>
          {/* What the channel actually publishes, straight from YouTube —
              the answer to "is that playlist public yet?" before blaming
              the sync for not having it. */}
          <Link href="/classes/video/playlists" asChild>
            <Pressable style={styles.adminChip} accessibilityRole="button">
              <Text style={styles.adminChipText}>PLAYLISTS</Text>
            </Pressable>
          </Link>
          <Link href="/classes/video/create" asChild>
            <Pressable
              style={StyleSheet.flatten([styles.adminChip, styles.adminChipPrimary])}
              accessibilityRole="button"
              accessibilityLabel="Add a video"
            >
              <Text style={[styles.adminChipText, styles.adminChipTextPrimary]}>+ VIDEO</Text>
            </Pressable>
          </Link>
          {/* The only trigger there is. No cron, nothing on screen open —
              the channel is as current as the last tap of this. */}
          <Pressable
            onPress={runSync}
            disabled={sync.isPending}
            style={({ pressed }) =>
              StyleSheet.flatten([
                styles.adminChip,
                pressed && styles.adminChipPressed,
                sync.isPending && styles.adminChipDisabled,
              ])
            }
            accessibilityRole="button"
            accessibilityLabel="Sync videos from YouTube"
            accessibilityState={{ disabled: sync.isPending, busy: sync.isPending }}
          >
            <Text style={styles.adminChipText}>{sync.isPending ? "SYNCING…" : "SYNC NOW"}</Text>
          </Pressable>
        </View>
      ) : null}

      {lastSynced || syncFailed ? (
        <Text style={[styles.syncLine, syncFailed && styles.syncLineBad]}>
          {syncFailed
            ? `LAST SYNC FAILED${syncState?.last_error ? ` / ${syncState.last_error.slice(0, 120)}` : ""}`
            : `CHANNEL PULLED IN ${(lastSynced ?? "").toUpperCase()}`}
        </Text>
      ) : null}

      <View style={styles.searchRow}>
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="Search classes"
          placeholderTextColor={videoColors.inkFaint}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Search classes"
        />
        {isSearching ? (
          <Pressable
            onPress={() => setQuery("")}
            style={styles.searchClear}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            hitSlop={8}
          >
            <Text style={styles.searchClearText}>✕</Text>
          </Pressable>
        ) : null}
      </View>

      {/* A flat list of videos is the one shape the design spec's
          reverse-chronological feed genuinely fits: results span every
          section, so section grouping would say nothing here. */}
      {isSearching ? (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>
          {search.isLoading ? <Text style={styles.note}>Searching…</Text> : null}
          {search.error ? (
            <Text style={[styles.note, styles.noteError]}>Couldn't search.</Text>
          ) : null}
          {!search.isLoading && !search.error && results.length === 0 ? (
            <View style={styles.emptySearch}>
              <Text style={styles.emptySearchTitle}>Nothing matches "{query.trim()}".</Text>
              <Pressable onPress={() => setQuery("")} accessibilityRole="button">
                <Text style={styles.emptySearchAction}>SHOW ALL VIDEOS</Text>
              </Pressable>
            </View>
          ) : null}
          {results.map((item) => (
            <VideoCard
              key={item.id}
              item={item}
              progress={progress.get(item.id) ?? null}
              onPress={() =>
                router.push({ pathname: "/classes/video/[classId]", params: { classId: item.id } })
              }
            />
          ))}
        </ScrollView>
      ) : (
      <ScrollView contentContainerStyle={styles.content} refreshControl={refreshControl}>
        {!hasAnything ? (
          <View style={styles.centered}>
            <Text style={styles.note}>No classes yet.</Text>
          </View>
        ) : null}

        {categories.map((category) => {
          const categorySections = sectionsByCategory.get(category) ?? [];
          // An empty category is only worth a heading for an admin, who can
          // do something about it.
          if (categorySections.length === 0 && !canManage) return null;

          return (
            <View key={category} style={styles.categoryBlock}>
              <Text style={styles.categoryTitle}>{classCategoryLabel(category).toUpperCase()}</Text>
              {categorySections.length === 0 ? (
                <Text style={styles.emptyCategory}>No sections yet.</Text>
              ) : (
                categorySections.map((section) => {
                  const stats = counts.get(section.id);
                  return (
                    <SectionRow
                      key={section.id}
                      href={{
                        pathname: "/classes/video/section/[sectionId]",
                        params: { sectionId: section.id },
                      }}
                      name={section.name}
                      count={stats?.count ?? 0}
                      thumbnailId={stats?.latestYoutubeId ?? null}
                      note={section.youtube_playlist_id ? "SYNCED" : null}
                    />
                  );
                })
              )}
            </View>
          );
        })}

        {/* Videos the sync pulled off the channel that aren't in any mapped
            playlist. Shown to everyone — they're watchable — and it's also
            the admin's to-file pile. */}
        {(unsorted?.count ?? 0) > 0 ? (
          <View style={styles.categoryBlock}>
            <Text style={styles.categoryTitle}>UNSORTED</Text>
            <SectionRow
              href={{
                pathname: "/classes/video/section/[sectionId]",
                params: { sectionId: UNSORTED_SECTION_ID },
              }}
              name="From the channel"
              count={unsorted?.count ?? 0}
              thumbnailId={unsorted?.latestYoutubeId ?? null}
              note={canManage ? "NOT FILED" : null}
            />
          </View>
        ) : null}

        {/* The devotee's half of the push the sync sends. Lives here rather
            than in a settings screen for the same reason the darshan toggle
            sits on the darshan screen: it is about this content. */}
        {devotee ? (
          <View style={styles.notifRow}>
            <Text style={styles.notifLabel}>NOTIFY ME ABOUT NEW CLASSES</Text>
            <Switch
              value={devotee.class_notifications_enabled}
              onValueChange={(value) =>
                setClassNotifications.mutate({ devoteeId: devotee.id, enabled: value })
              }
              trackColor={{ true: videoColors.accent, false: videoColors.surface2 }}
              accessibilityLabel="Notify me about new classes"
            />
          </View>
        ) : null}
      </ScrollView>
      )}

      <ToastBanner message={toast.message} />
    </View>
  );
}

function SectionRow({
  href,
  name,
  count,
  thumbnailId,
  note,
}: {
  href: { pathname: "/classes/video/section/[sectionId]"; params: { sectionId: string } };
  name: string;
  count: number;
  thumbnailId: string | null;
  note: string | null;
}) {
  return (
    <Link href={href} asChild>
      <Pressable style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
        {thumbnailId ? (
          <Image source={{ uri: youtubeThumbnailUrl(thumbnailId) }} style={styles.rowThumbnail} />
        ) : (
          <View style={StyleSheet.flatten([styles.rowThumbnail, styles.rowThumbnailEmpty])}>
            <Text style={styles.rowThumbnailIcon}>▶</Text>
          </View>
        )}
        <View style={styles.rowBody}>
          <Text style={styles.rowTitle} numberOfLines={2}>
            {name}
          </Text>
          <Text style={styles.rowSubtitle}>
            {count} VIDEO{count === 1 ? "" : "S"}
            {note ? <Text style={styles.rowSeparator}> / </Text> : null}
            {note}
          </Text>
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: videoColors.bg,
  },
  centered: {
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  note: {
    ...videoTypography.body,
    color: videoColors.inkMute,
  },
  noteError: {
    color: videoColors.danger,
  },
  adminRow: {
    flexDirection: "row",
    // Wraps rather than squeezing: four chips no longer fit on one line on
    // a narrow phone, and a clipped "SYNC NOW" is worse than a second row.
    flexWrap: "wrap",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: videoColors.hairline,
    backgroundColor: videoColors.bg,
  },
  adminChip: {
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: videoColors.hairline,
    paddingHorizontal: spacing.md,
    // 44 tall including padding, the section's minimum touch target.
    minHeight: 32,
    justifyContent: "center",
    backgroundColor: videoColors.surface,
  },
  adminChipPrimary: {
    backgroundColor: videoColors.accent,
    borderColor: videoColors.accent,
  },
  adminChipPressed: {
    backgroundColor: videoColors.surface2,
  },
  adminChipDisabled: {
    opacity: 0.5,
  },
  adminChipText: {
    ...videoTypography.label,
    color: videoColors.inkMute,
  },
  adminChipTextPrimary: {
    color: videoColors.onAccent,
  },
  syncLine: {
    ...videoTypography.eyebrow,
    color: videoColors.inkMute,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  syncLineBad: {
    color: videoColors.danger,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  searchInput: {
    flex: 1,
    ...videoTypography.body,
    color: videoColors.ink,
    backgroundColor: videoColors.surface,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: videoColors.hairline,
    paddingHorizontal: spacing.md,
    minHeight: 40,
  },
  searchClear: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  searchClearText: {
    ...videoTypography.body,
    color: videoColors.inkMute,
  },
  emptySearch: {
    paddingVertical: spacing.xl,
    gap: spacing.md,
  },
  emptySearchTitle: {
    ...videoTypography.title,
    color: videoColors.ink,
  },
  emptySearchAction: {
    ...videoTypography.label,
    color: videoColors.accent,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.huge,
  },
  notifRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: videoColors.hairline,
  },
  notifLabel: {
    ...videoTypography.label,
    color: videoColors.inkMute,
    flex: 1,
  },
  categoryBlock: {
    marginBottom: spacing.xl,
  },
  categoryTitle: {
    ...videoTypography.display,
    color: videoColors.ink,
    marginBottom: spacing.md,
  },
  emptyCategory: {
    ...videoTypography.body,
    color: videoColors.inkMute,
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: videoColors.hairline,
  },
  rowPressed: {
    opacity: 0.6,
  },
  rowThumbnail: {
    width: 112,
    height: 63,
    borderRadius: 6,
    backgroundColor: videoColors.surface2,
  },
  rowThumbnailEmpty: {
    alignItems: "center",
    justifyContent: "center",
  },
  rowThumbnailIcon: {
    ...videoTypography.body,
    color: videoColors.inkFaint,
  },
  rowBody: {
    flex: 1,
  },
  rowTitle: {
    ...videoTypography.title,
    color: videoColors.ink,
  },
  rowSubtitle: {
    ...videoTypography.meta,
    color: videoColors.inkMute,
    marginTop: 4,
  },
  rowSeparator: {
    color: videoColors.inkFaint,
  },
});
