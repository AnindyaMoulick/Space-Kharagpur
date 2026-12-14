import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  istToday,
  splitAnnouncements,
  useAnnouncements,
  useDeleteAnnouncement,
  useProfile,
  type Announcement,
} from "@space-kharagpur/api";
import { radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { useTheme, useThemedStyles } from "../../../theme/ThemeProvider";
import type { AppTheme } from "../../../theme/themes";
import { RemoteImage } from "../../../components/homeContent/RemoteImage";
import {
  AdminMenuButton,
  TabSwitch,
} from "../../../components/homeContent/listParts";
import { formatDateLabel } from "../../../components/homeContent/formParts";
import { confirmDestructive } from "../../../utils/confirm";

type Tab = "current" | "past";
const TABS = [
  { key: "current", label: "Current" },
  { key: "past", label: "Past" },
] as const;

/** See All: every announcement, Current and Past. */
export default function AnnouncementsScreen() {
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  const { isAdmin } = useProfile();
  const { data, isLoading, error, refetch, isRefetching } = useAnnouncements();
  const remove = useDeleteAnnouncement();
  const [tab, setTab] = useState<Tab>("current");
  const lists = useMemo(() => splitAnnouncements(data ?? []), [data]);
  const items = lists[tab];

  // Opened from a notification: show that announcement's tab, scroll to it
  // and outline it.
  const { id: focusId } = useLocalSearchParams<{ id?: string }>();
  const listRef = useRef<FlatList<Announcement>>(null);
  const scrolledTo = useRef<string | null>(null);
  const focusTab: Tab | null = !focusId
    ? null
    : lists.current.some((a) => a.id === focusId)
      ? "current"
      : lists.past.some((a) => a.id === focusId)
        ? "past"
        : null;
  const [switchedFor, setSwitchedFor] = useState<string | null>(null);
  if (focusId && focusTab && switchedFor !== focusId) {
    setSwitchedFor(focusId);
    setTab(focusTab);
  }
  useEffect(() => {
    if (!focusId || focusTab !== tab || scrolledTo.current === focusId) return;
    const index = lists[tab].findIndex((a) => a.id === focusId);
    if (index < 0) return;
    scrolledTo.current = focusId;
    const timer = setTimeout(() => listRef.current?.scrollToIndex({ index, viewPosition: 0, animated: true }), 300);
    return () => clearTimeout(timer);
  }, [focusId, focusTab, lists, tab]);

  const onDelete = async (item: Announcement) => {
    const ok = await confirmDestructive(
      "Delete announcement?",
      "It will be removed for everyone. This can't be undone.",
    );
    if (!ok) return;
    remove.mutate(item, {
      onError: (e) =>
        Alert.alert(
          "Couldn't delete",
          e instanceof Error ? e.message : String(e),
        ),
    });
  };

  return (
    <View style={styles.screen}>
      <TabSwitch value={tab} tabs={TABS} onChange={setTab} />
      <FlatList
        ref={listRef}
        data={items}
        onScrollToIndexFailed={({ averageItemLength, index }) =>
          listRef.current?.scrollToOffset({ offset: averageItemLength * index, animated: true })
        }
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshing={isRefetching}
        onRefresh={refetch}
        ListEmptyComponent={
          isLoading ? null : (
            <Text style={styles.empty}>
              {error
                ? "Couldn't load announcements. Pull down to try again."
                : tab === "current"
                  ? isAdmin
                    ? "No announcements yet – tap + on the home screen to add one."
                    : "No announcements right now."
                  : "No past announcements."}
            </Text>
          )
        }
        renderItem={({ item }) => {
          const imageUrl = item.image_url;
          return (
            <View style={[styles.row, item.id === focusId && { borderColor: theme.accent, borderWidth: 2 }]}>
              <Pressable
                style={({ pressed }) => [
                  styles.rowMain,
                  imageUrl && pressed && { opacity: 0.85 },
                ]}
                disabled={!imageUrl}
                onPress={() =>
                  imageUrl &&
                  router.push({
                    pathname: "/image-viewer",
                    params: { uri: imageUrl, title: item.title ?? "" },
                  })
                }
                accessibilityRole={imageUrl ? "imagebutton" : undefined}
                accessibilityLabel={
                  imageUrl
                    ? `${item.title ?? "Announcement"}, open full screen`
                    : undefined
                }
              >
                {imageUrl ? (
                  <RemoteImage
                    uri={imageUrl}
                    contentFit="contain"
                    style={styles.thumb}
                  />
                ) : null}
                <View style={styles.rowText}>
                  <Text
                    style={styles.title}
                    numberOfLines={imageUrl ? 2 : undefined}
                  >
                    {item.title || "Announcement"}
                  </Text>
                  {item.text ? (
                    // Text-only announcements show their whole text here.
                    <Text
                      style={styles.body}
                      numberOfLines={imageUrl ? 3 : undefined}
                    >
                      {item.text}
                    </Text>
                  ) : null}
                  <Text style={styles.meta}>
                    {item.show_until
                      ? `${tab === "past" ? "Showed" : "Shows"} until ${formatDateLabel(item.show_until)}`
                      : `Posted ${formatDateLabel(istToday(new Date(item.created_at)))}`}
                  </Text>
                </View>
              </Pressable>
              {isAdmin ? (
                <AdminMenuButton
                  label={item.title || "Announcement"}
                  onEdit={() =>
                    router.push({
                      pathname: "/announcements/edit",
                      params: { id: item.id },
                    })
                  }
                  onDelete={() => onDelete(item)}
                />
              ) : null}
            </View>
          );
        }}
      />
      {remove.isPending ? (
        <Text
          style={[styles.meta, { textAlign: "center", color: theme.accent }]}
        >
          Deleting…
        </Text>
      ) : null}
    </View>
  );
}

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: t.background,
    },
    list: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.xxl,
      gap: spacing.md,
    },
    row: {
      flexDirection: "row",
      alignItems: "flex-start",
      backgroundColor: t.surface,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderColor: t.divider,
      padding: spacing.md,
      ...shadows.card,
    },
    rowMain: {
      flex: 1,
      flexDirection: "row",
      gap: spacing.md,
    },
    thumb: {
      width: 84,
      height: 84,
      borderRadius: radii.md,
    },
    rowText: {
      flex: 1,
      gap: 2,
    },
    title: {
      ...typography.cardTitle,
      fontSize: 16,
      lineHeight: 22,
      color: t.text,
    },
    body: {
      ...typography.caption,
      color: t.textSecondary,
    },
    meta: {
      ...typography.caption,
      fontSize: 12,
      color: t.textSecondary,
      marginTop: 2,
    },
    empty: {
      ...typography.body,
      color: t.textSecondary,
      textAlign: "center",
      marginTop: spacing.xxl,
    },
  });
