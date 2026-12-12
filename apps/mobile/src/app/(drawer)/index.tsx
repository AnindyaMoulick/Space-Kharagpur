import { useMemo } from "react";
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import Svg, { Circle, Path } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  formatDevoteeDisplayName,
  useCan,
  useFavoriteIds,
  useProfile,
  useTodayDarshans,
  useToggleFavorite,
  type Darshan,
} from "@space-kharagpur/api";
import { radii, spacing, typography } from "@space-kharagpur/ui";
import { useHomeColors, useHomeStyles, type HomeColors } from "../../constants/homeTheme";
import {
  ANNOUNCEMENTS,
  DARSHAN_STATUS,
  EVENTS,
  INSPIRATIONS,
  PROGRAMS_BANNER,
  QUICK_ACTIONS,
  SOCIAL_LINKS,
  TEMPLE_360,
  type EventItem,
  type Inspiration,
} from "../../constants/home";
import { sortBySlot } from "../../constants/darshan";
import { AnnouncementCarousel } from "../../components/home/AnnouncementCarousel";
import { BannerCard } from "../../components/home/BannerCard";
import { ContentCard } from "../../components/home/ContentCard";
import { DarshanHero } from "../../components/home/DarshanHero";
import { PaisleyOrnament } from "../../components/home/PaisleyOrnament";
import { QuickActionCircle } from "../../components/home/QuickActionCircle";
import { SectionHeader } from "../../components/home/SectionHeader";
import { Shelf, SHELF_EDGE, useShelfCardWidth } from "../../components/home/Shelf";
import { SocialRow } from "../../components/home/SocialRow";

/**
 * Home is one vertical scroll of stacked "shelf" sections, in the order the
 * design language prescribes: header, quick actions, announcements, status,
 * darshan, programs, events, inspirations, 360°, social.
 *
 * Every section is a composition of the shared pieces in components/home/ —
 * nothing here defines its own card shape. If a new section needs a shape
 * these don't cover, the shape belongs in components/home/, not inline.
 */
export default function HomeScreen() {
  const { devotee } = useProfile();
  const { canAny } = useCan();
  const { data: todayDarshans } = useTodayDarshans();
  const { data: favoriteIds } = useFavoriteIds(devotee?.id);
  const toggleFavorite = useToggleFavorite(devotee?.id);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const homeColors = useHomeColors();
  const styles = useHomeStyles(makeStyles);

  const actions = QUICK_ACTIONS.filter((action) => !action.requires || canAny(action.requires));
  const contentWidth = width - SHELF_EDGE * 2;
  const shelfCardWidth = useShelfCardWidth();

  /**
   * The day's hero: latest published darshan in slot order.
   * `useTodayDarshans` is keyed on today's date, so this turns over on its
   * own as the day's photographs are published.
   */
  const heroDarshan = useMemo<Darshan | null>(() => {
    const sorted = sortBySlot(todayDarshans ?? []);
    if (sorted.length === 0) return null;
    return sorted.reduce((latest, d) => (d.created_at > latest.created_at ? d : latest), sorted[0] as Darshan);
  }, [todayDarshans]);

  // useFavoriteIds hands back a Set (its `select` builds one), not an array.
  const isHeroFavorite = Boolean(heroDarshan && favoriteIds?.has(heroDarshan.id));

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      stickyHeaderIndices={[0]}
      showsVerticalScrollIndicator={false}
    >
      {/* 1 — Sticky header. The outer View is what the ScrollView makes
          sticky: it restyles that direct child, so the actual row lives one
          level in and keeps its layout. paddingTop clears the phone's
          status bar (clock, battery) — the app draws edge-to-edge. */}
      <View style={styles.headerSticky}>
        <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
          <PaisleyOrnament corner="tl" size={110} opacity={0.12} color={homeColors.headerText} />
          <View style={styles.headerText}>
            <Text style={styles.greeting}>Hare Krishna!</Text>
            <Text style={styles.name} numberOfLines={1} ellipsizeMode="tail">
              {devotee ? formatDevoteeDisplayName(devotee) : "Devotee"}
            </Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => router.push("/settings")}
              accessibilityRole="button"
              accessibilityLabel="Settings"
              style={({ pressed }) => [styles.settingsButton, pressed && styles.pressed]}
            >
              <SettingsGlyph color={homeColors.headerText} />
            </Pressable>
            <Pressable
              onPress={() => router.push("/profile")}
              accessibilityRole="button"
              accessibilityLabel="Open your profile"
              style={({ pressed }) => pressed && styles.pressed}
            >
              {devotee?.avatar_url ? (
                <Image source={{ uri: devotee.avatar_url }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.avatarFallback]}>
                  <Text style={styles.avatarInitial}>
                    {(devotee?.name ?? "D").trim().charAt(0).toUpperCase()}
                  </Text>
                </View>
              )}
            </Pressable>
          </View>
        </View>
      </View>

      {/* 2 — Quick actions. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.quickActions}
      >
        {actions.map((action) => (
          <QuickActionCircle key={action.key} label={action.label} icon={action.icon} href={action.href} />
        ))}
      </ScrollView>

      {/* 3 — Announcements. */}
      <AnnouncementCarousel items={ANNOUNCEMENTS} />

      {/* 4 — Darshan status, then the "Program Information" heading that
          opens the banner under it. The banner's own bottom margin is off
          and the air around the heading is a real spacer instead, so what
          separates the two cards is exactly what's set here. */}
      <BannerCard
        title={DARSHAN_STATUS.title}
        pill={DARSHAN_STATUS.pill}
        href="/darshan"
        gapBelow={0}
      />
      <Text style={styles.programInfoHeading}>Program Information</Text>

      {/* 5 — Deity Darshan hero. The whole section drops out when nothing is
          published for today rather than showing an empty placeholder — the
          Darshan banner above already links into the section. */}
      {heroDarshan ? (
        <View style={styles.section}>
          <SectionHeader title="Deity Darshan" href="/darshan" />
          <View style={styles.sectionInset}>
            <DarshanHero
              darshan={heroDarshan}
              width={contentWidth}
              isFavorite={isHeroFavorite}
              onToggleFavorite={() =>
                toggleFavorite.mutate({ darshan: heroDarshan, isFavorited: isHeroFavorite })
              }
            />
          </View>
        </View>
      ) : null}

      {/* 6 — Programs Near You. */}
      <BannerCard title={PROGRAMS_BANNER.title} pill={PROGRAMS_BANNER.pill} />

      {/* 7 — Events. */}
      <Shelf
        title="Events"
        data={EVENTS}
        keyExtractor={(item) => item.key}
        renderItem={({ item }) => <EventCard event={item} width={shelfCardWidth} />}
      />

      {/* 8 — Our Inspirations. Taller cards: the glories paragraph is the point. */}
      <Shelf
        title="Our Inspirations"
        data={INSPIRATIONS}
        keyExtractor={(item) => item.key}
        renderItem={({ item }) => <InspirationCard inspiration={item} width={shelfCardWidth} />}
      />

      {/* 9 — Temple 360°. */}
      <View style={styles.section}>
        <SectionHeader title={TEMPLE_360.label} />
        <View style={styles.sectionInset}>
          <Pressable
            onPress={() => Linking.openURL(TEMPLE_360.url)}
            accessibilityRole="link"
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Image
              source={{ uri: TEMPLE_360.imageUrl }}
              style={[styles.panorama, { width: contentWidth, height: contentWidth / (16 / 9) }]}
            />
            <Text style={styles.panoramaSubtitle}>{TEMPLE_360.subtitle}</Text>
          </Pressable>
        </View>
      </View>

      {/* 10 — Social Media. */}
      <View style={styles.section}>
        <SectionHeader title="Social Media" />
        <SocialRow links={SOCIAL_LINKS} />
      </View>
    </ScrollView>
  );
}

function EventCard({ event, width }: { event: EventItem; width: number }) {
  return (
    <ContentCard
      width={width}
      image={{ uri: event.imageUrl }}
      title={event.title}
      subtitle={event.subtitle}
      footer="See Event →"
    />
  );
}

function InspirationCard({ inspiration, width }: { inspiration: Inspiration; width: number }) {
  return (
    <ContentCard
      width={width}
      image={inspiration.photo}
      // Near-square, unlike the 150 the other cards use: the photos are a
      // square portrait and a wide banner, and `cover` on a short box would
      // crop the square one straight through the top of the head.
      imageHeight={250}
      title={inspiration.name}
      meta={inspiration.role}
      body={inspiration.glories}
    />
  );
}

const AVATAR_SIZE = 46;

/** Gear outline for the Settings button in the home header. */
function SettingsGlyph({ color }: { color: string }) {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <Circle cx={12} cy={12} r={3} />
      <Path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </Svg>
  );
}

const makeStyles = (homeColors: HomeColors) =>
  StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: homeColors.background,
  },
  content: {
    paddingBottom: spacing.xxl,
  },
  headerSticky: {
    backgroundColor: homeColors.header,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    backgroundColor: homeColors.header,
    // The paisley is absolutely positioned inside this row, so it has to be
    // clipped here or it draws over the section below when the header
    // sticks.
    overflow: "hidden",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  headerText: {
    flex: 1,
    // Lets a long name shrink and truncate instead of pushing the icons.
    minWidth: 0,
  },
  greeting: {
    ...typography.caption,
    // Smaller than the caption token elsewhere: this line sits directly
    // above the name and the pair reads as one small block.
    fontSize: 11,
    lineHeight: 15,
    color: homeColors.headerText,
  },
  name: {
    ...typography.greetingName,
    color: homeColors.headerText,
  },
  // 24px gear in a 44px tap area.
  settingsButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    backgroundColor: homeColors.surfaceIce,
  },
  avatarFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitial: {
    ...typography.cardTitle,
    color: homeColors.heading,
  },
  // Scrolls sideways (admins get 7 actions) with the page's 16px padding at
  // both ends, 20px below the header and 24px above the next section.
  quickActions: {
    paddingHorizontal: spacing.lg,
    paddingTop: 20,
    paddingBottom: spacing.xl,
    gap: spacing.sm,
  },
  section: {
    marginBottom: spacing.xl,
  },
  sectionInset: {
    paddingHorizontal: spacing.lg,
  },
  /**
   * Sits under the darshan status banner (which has no bottom margin), so
   * its top margin is the standard 24px section gap.
   */
  programInfoHeading: {
    ...typography.sectionHeader,
    color: homeColors.heading,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xl,
    marginBottom: spacing.lg,
  },
  pressed: {
    opacity: 0.85,
  },
  panorama: {
    borderRadius: radii.lg,
    backgroundColor: homeColors.surfaceIce,
  },
  panoramaSubtitle: {
    ...typography.meta,
    color: homeColors.body,
    marginTop: spacing.sm,
  },
});
