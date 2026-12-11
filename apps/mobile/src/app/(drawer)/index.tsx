import { useMemo } from "react";
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Link, useNavigation } from "expo-router";
import {
  formatDevoteeDisplayName,
  useFavoriteIds,
  useProfile,
  useTodayDarshans,
  useToggleFavorite,
  type Darshan,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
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
  const navigation = useNavigation();
  const { isAdmin, devotee } = useProfile();
  const { data: todayDarshans } = useTodayDarshans();
  const { data: favoriteIds } = useFavoriteIds(devotee?.id);
  const toggleFavorite = useToggleFavorite(devotee?.id);
  const { width } = useWindowDimensions();

  const actions = QUICK_ACTIONS.filter((action) => !action.adminOnly || isAdmin);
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
      {/* 1 — Sticky header. Paisley watermark behind the greeting, avatar right. */}
      <View style={styles.header}>
        <PaisleyOrnament corner="tl" size={110} opacity={0.15} />
        {/* This screen hides the navigator's header (see the drawer layout),
            so the drawer needs an opener of its own here. */}
        <Pressable
          // expo-router's useNavigation() types down to the common
          // navigator surface, which has no openDrawer — the object at
          // runtime is the drawer's, so this reaches past the narrower type.
          onPress={() => (navigation as unknown as { openDrawer: () => void }).openDrawer()}
          accessibilityRole="button"
          accessibilityLabel="Open menu"
          hitSlop={8}
          style={styles.menuButton}
        >
          <Text style={styles.menuGlyph}>☰</Text>
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.greeting}>Hare Krishna!</Text>
          <Text style={styles.name} numberOfLines={1}>
            {devotee ? formatDevoteeDisplayName(devotee) : "Devotee"}
          </Text>
        </View>
        <Link href="/profile" asChild>
          <Pressable accessibilityRole="button" accessibilityLabel="Open your profile">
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
        </Link>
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

const AVATAR_SIZE = 44;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingBottom: spacing.xxl,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
    backgroundColor: colors.background,
    // The paisley is absolutely positioned inside this row, so it has to be
    // clipped here or it draws over the section below when the header
    // sticks.
    overflow: "hidden",
  },
  menuButton: {
    marginRight: spacing.md,
  },
  menuGlyph: {
    fontSize: 22,
    color: colors.primary,
  },
  headerText: {
    flex: 1,
  },
  greeting: {
    ...typography.caption,
    // Smaller than the caption token elsewhere: this line sits directly
    // above the name and the pair reads as one small block.
    fontSize: 11,
    lineHeight: 15,
    color: colors.greeting,
  },
  name: {
    ...typography.greetingName,
    color: colors.primary,
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    backgroundColor: colors.surfaceMuted,
  },
  avatarFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitial: {
    ...typography.cardTitle,
    color: colors.primary,
  },
  quickActions: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  section: {
    marginBottom: spacing.xl,
  },
  sectionInset: {
    paddingHorizontal: spacing.lg,
  },
  /**
   * Sits between the darshan status banner and "Programs Near You". Its own
   * margins are the whole gap on both sides — the banners above and below
   * contribute none, so these two numbers are what lands on screen.
   *
   * Written out here rather than reusing SectionHeader: that component
   * carries a bottom margin of its own, which would quietly add to the 40.
   */
  programInfoHeading: {
    ...typography.sectionHeader,
    color: colors.primary,
    paddingHorizontal: spacing.lg,
    marginTop: 60,
    marginBottom: 40,
  },
  pressed: {
    opacity: 0.85,
  },
  panorama: {
    borderRadius: radii.lg,
    backgroundColor: colors.surfaceMuted,
  },
  panoramaSubtitle: {
    ...typography.meta,
    color: colors.textBody,
    marginTop: spacing.sm,
  },
});
