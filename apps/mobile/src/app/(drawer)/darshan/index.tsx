import { useMemo } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { Link, router } from "expo-router";
import {
  useProfile,
  useSetDarshanNotificationsEnabled,
  useTodayDarshans,
  type Darshan,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { formatSlotLabel, sortBySlot } from "../../../constants/darshan";
import { DarshanImage, DarshanThumb } from "../../../components/darshan/DarshanImage";
import { SlotBadge } from "../../../components/darshan/SlotBadge";

export default function TodayDarshanScreen() {
  const { devotee } = useProfile();
  const { data, isLoading, error, refetch, isRefetching } = useTodayDarshans();
  const setNotificationsEnabled = useSetDarshanNotificationsEnabled();

  const sorted = useMemo(() => sortBySlot(data ?? []), [data]);
  const hero = useMemo(
    () =>
      sorted.length === 0
        ? null
        : sorted.reduce((latest, d) => (d.created_at > latest.created_at ? d : latest), sorted[0] as Darshan),
    [sorted],
  );
  const otherSlots = useMemo(() => sorted.filter((d) => d.id !== hero?.id), [sorted, hero]);

  const openViewer = (darshan: Darshan) => {
    router.push({ pathname: "/darshan/[id]", params: { id: darshan.id, context: "today" } });
  };

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>Loading today's Darshan…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={[typography.body, { color: colors.semantic.danger }]}>Couldn't load Darshan.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} />}
    >
      {devotee ? (
        <View style={styles.notifRow}>
          <Text style={styles.notifLabel}>🔔 Daily Darshan notifications</Text>
          <Switch
            value={devotee.darshan_notifications_enabled}
            onValueChange={(value) =>
              setNotificationsEnabled.mutate({ devoteeId: devotee.id, enabled: value })
            }
            trackColor={{ true: colors.saffron[500] }}
          />
        </View>
      ) : null}

      {hero ? (
        <>
          <Pressable onPress={() => openViewer(hero)} style={styles.hero}>
            <DarshanImage darshan={hero} style={StyleSheet.absoluteFill} />
            <SlotBadge slot={hero.slot} style={styles.heroBadge} />
          </Pressable>

          {otherSlots.length > 0 ? (
            <>
              <Text style={styles.sectionTitle}>Today's other slots</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip}>
                {otherSlots.map((darshan) => (
                  <Pressable key={darshan.id} onPress={() => openViewer(darshan)} style={styles.stripItem}>
                    <DarshanThumb darshan={darshan} style={styles.stripImage} />
                    <Text style={styles.stripLabel} numberOfLines={1}>
                      {formatSlotLabel(darshan.slot)}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          ) : null}
        </>
      ) : (
        <View style={styles.centered}>
          <Text style={styles.emptyIcon}>🙏</Text>
          <Text style={typography.body}>Nothing published for today yet — check back soon.</Text>
        </View>
      )}

      <Link href="/darshan/archive" asChild>
        <Pressable style={styles.archiveLink}>
          <Text style={styles.archiveLinkText}>View Archive →</Text>
        </Pressable>
      </Link>

      {devotee ? (
        <Link href="/darshan/upload" asChild>
          <Pressable style={styles.favoritesLink}>
            <Text style={styles.favoritesLinkText}>📷 Add a Darshan Photo</Text>
          </Pressable>
        </Link>
      ) : null}

      <Link href="/darshan/favorites" asChild>
        <Pressable style={styles.favoritesLink}>
          <Text style={styles.favoritesLinkText}>❤️ My Favorites</Text>
        </Pressable>
      </Link>
    </ScrollView>
  );
}

const HERO_HEIGHT = 420;
const STRIP_ITEM_SIZE = 100;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.neutral[50],
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xxl,
    gap: spacing.md,
  },
  emptyIcon: {
    fontSize: 40,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.huge,
  },
  notifRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  notifLabel: {
    ...typography.bodyMedium,
    color: colors.text,
  },
  hero: {
    height: HERO_HEIGHT,
    borderRadius: radii.xl,
    overflow: "hidden",
    backgroundColor: colors.neutral[200],
    justifyContent: "flex-end",
    padding: spacing.lg,
  },
  heroBadge: {},
  sectionTitle: {
    ...typography.label,
    color: colors.neutral[500],
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  strip: {
    flexDirection: "row",
  },
  stripItem: {
    width: STRIP_ITEM_SIZE,
    marginRight: spacing.md,
  },
  stripImage: {
    width: STRIP_ITEM_SIZE,
    height: STRIP_ITEM_SIZE,
    borderRadius: radii.md,
    backgroundColor: colors.neutral[200],
  },
  stripLabel: {
    ...typography.caption,
    color: colors.neutral[600],
    marginTop: spacing.xs,
    textAlign: "center",
  },
  archiveLink: {
    marginTop: spacing.xxl,
    alignItems: "center",
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.saffron[500],
  },
  archiveLinkText: {
    ...typography.bodyMedium,
    color: colors.neutral[0],
  },
  favoritesLink: {
    marginTop: spacing.sm,
    alignItems: "center",
    paddingVertical: spacing.md,
  },
  favoritesLinkText: {
    ...typography.bodyMedium,
    color: colors.saffron[700],
  },
});
