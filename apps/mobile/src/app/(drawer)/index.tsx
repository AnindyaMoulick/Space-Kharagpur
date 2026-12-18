import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useNavigation } from "expo-router";
import { StatusBar } from "expo-status-bar";
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  formatDevoteeDisplayName,
  useCan,
  useDarshanSchedule,
  useProfile,
} from "@space-kharagpur/api";
import { radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { HOME_MAX_WIDTH, useHomeColors, useHomeStyles, useHomeWidth, type HomeColors } from "../../constants/homeTheme";
import {
  INSPIRATIONS,
  QUICK_ACTIONS,
  SOCIAL_LINKS,
  TEMPLE_360,
  type Inspiration,
} from "../../constants/home";
import { AnnouncementsSection } from "../../components/home/AnnouncementCarousel";
import { HomeEventsSection } from "../../components/home/HomeEventsSection";
import { ProgramsSection } from "../../components/home/ProgramsSection";
import { BannerCard } from "../../components/home/BannerCard";
import { ContentCard } from "../../components/home/ContentCard";
import { DriveDarshanCarousel } from "../../components/home/DriveDarshanCarousel";
import { useDriveDarshan } from "../../hooks/useDriveDarshan";
import { formatDarshanDate } from "../../utils/driveDarshan";
import { darshanBannerText, useDarshanStatus } from "../../utils/darshanSchedule";
import { QuickActionCircle } from "../../components/home/QuickActionCircle";
import { SectionHeader } from "../../components/home/SectionHeader";
import { Shelf, SHELF_EDGE, useShelfCardWidth } from "../../components/home/Shelf";
import { SocialRow } from "../../components/home/SocialRow";
import { LotusDivider, MenuGlyph, TempleHeaderWatermark } from "../../components/home/TempleMotifs";
import { usePullToRefresh } from "../../hooks/usePullToRefresh";

/**
 * Sacred Temple Home Dashboard:
 * Architectural sticky sanctuary header, temple medallion services dock,
 * live Darshan status sanctuary card, announcements, weekly temple programs,
 * gallery-framed daily Darshan, upcoming festivals, Acharya inspirations,
 * 360° virtual temple tour card, community links, and Mahamantra footer.
 */
export default function HomeScreen() {
  const navigation = useNavigation();
  const refreshControl = usePullToRefresh();
  const { devotee } = useProfile();
  const { canAny } = useCan();
  const darshan = useDriveDarshan();
  const { data: schedule } = useDarshanSchedule();
  const hasSchedule = (schedule?.length ?? 0) > 0;
  const darshanStatus = useDarshanStatus(schedule);
  const statusBanner = darshanBannerText(darshanStatus, hasSchedule);
  const pageWidth = useHomeWidth();
  const insets = useSafeAreaInsets();
  const homeColors = useHomeColors();
  const styles = useHomeStyles(makeStyles);

  const actions = QUICK_ACTIONS.filter((action) => !action.requires || canAny(action.requires));
  const contentWidth = pageWidth - SHELF_EDGE * 2;
  const shelfCardWidth = useShelfCardWidth();

  return (
    <View style={styles.outerCanvas}>
      <StatusBar style={homeColors.isDark ? "light" : "dark"} />
      <ScrollView
        refreshControl={refreshControl}
        style={styles.screen}
        contentContainerStyle={styles.content}
        stickyHeaderIndices={[0]}
        showsVerticalScrollIndicator={false}
      >
        {/* 1 — Floating pill sanctuary header sitting below the native status bar */}
        <View style={[styles.headerSticky, { paddingTop: insets.top > 0 ? insets.top + spacing.sm : spacing.md }]}>
          <View style={styles.headerShadow}>
            <View style={styles.header}>
              <TempleHeaderWatermark color={homeColors.headerText} />
              <Pressable
                onPress={() => navigation.dispatch({ type: "OPEN_DRAWER" })}
                accessibilityRole="button"
                accessibilityLabel="Open navigation menu"
                hitSlop={6}
                style={({ pressed }) => [styles.headerIconButton, pressed && styles.pressed]}
              >
                <MenuGlyph color={homeColors.headerText} />
              </Pressable>

              <View style={styles.headerText}>
                <Text style={styles.eyebrow} numberOfLines={1}>
                  ✦ SPACE KHARAGPUR
                </Text>
                <Text style={styles.greeting} numberOfLines={1}>
                  Hare Krishna
                </Text>
                <Text style={styles.devoteeName} numberOfLines={1} ellipsizeMode="tail">
                  {devotee ? formatDevoteeDisplayName(devotee) : "Devotee"}
                </Text>
              </View>

              <View style={styles.headerActions}>
                <Pressable
                  onPress={() => router.push("/settings")}
                  accessibilityRole="button"
                  accessibilityLabel="Settings"
                  hitSlop={6}
                  style={({ pressed }) => [styles.headerIconButton, pressed && styles.pressed]}
                >
                  <SettingsGlyph color={homeColors.headerText} />
                </Pressable>
                <Pressable
                  onPress={() => router.push("/profile")}
                  accessibilityRole="button"
                  accessibilityLabel="Open your profile"
                  style={({ pressed }) => [styles.avatarRing, pressed && styles.pressed]}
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
        </View>

        {/* 2 — Temple Services medallion dock */}
        <View style={styles.dockContainer}>
          <View style={styles.dockHeader}>
            <Text style={styles.dockEyebrow}>TEMPLE SERVICES</Text>
            <Text style={styles.dockHint}>Swipe for more ›</Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickActions}
          >
            {actions.map((action) => (
              <QuickActionCircle
                key={action.key}
                actionKey={action.key}
                label={action.label}
                icon={action.icon}
                href={action.href}
              />
            ))}
          </ScrollView>
        </View>

        {/* 3 — Live Darshan Status Sanctuary Card */}
        <BannerCard
          title={statusBanner.title}
          pill={statusBanner.pill}
          href="/darshan/schedule"
          statusMode={!hasSchedule ? "schedule" : darshanStatus.isOpen ? "open" : "closed"}
        />

        {/* 4 — Announcements */}
        <AnnouncementsSection />

        {/* 5 — Daily Deity Darshan Carousel */}
        <View style={styles.section}>
          <SectionHeader
            title={darshan.day ? `Darshan · ${formatDarshanDate(darshan.day.date)}` : "Deity Darshan"}
            href="/darshan"
          />
          <DriveDarshanCarousel day={darshan.day} isLoading={darshan.isLoading} width={pageWidth} />
        </View>

        <LotusDivider />

        {/* 6 — Temple Programs */}
        <ProgramsSection />

        {/* 7 — Upcoming Festivals & Events */}
        <HomeEventsSection />

        <LotusDivider />

        {/* 8 — Our Inspirations */}
        <Shelf
          title="Our Inspirations"
          data={INSPIRATIONS}
          keyExtractor={(item) => item.key}
          renderItem={({ item }) => <InspirationCard inspiration={item} width={shelfCardWidth} />}
        />

        {/* 9 — Virtual Temple 360° Sanctuary Tour */}
        <View style={styles.section}>
          <SectionHeader title={TEMPLE_360.label} />
          <View style={styles.sectionInset}>
            <Pressable
              onPress={() => Linking.openURL(TEMPLE_360.url)}
              accessibilityRole="link"
              style={({ pressed }) => [styles.panoramaCard, pressed && styles.pressed]}
            >
              <View style={[styles.panoramaMedia, { width: contentWidth, height: Math.round(contentWidth / (16 / 9)) }]}>
                <Image source={{ uri: TEMPLE_360.imageUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                <Svg style={styles.panoramaScrim} width="100%" height="68%" pointerEvents="none">
                  <Defs>
                    <LinearGradient id="temple360Scrim" x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="0" stopColor="#000000" stopOpacity="0" />
                      <Stop offset="1" stopColor="#000000" stopOpacity="0.78" />
                    </LinearGradient>
                  </Defs>
                  <Rect x="0" y="0" width="100%" height="100%" fill="url(#temple360Scrim)" />
                </Svg>
                <View style={styles.tourBadge}>
                  <Text style={styles.tourBadgeText}>360° VIRTUAL DARSHAN</Text>
                </View>
                <View style={styles.panoramaOverlay}>
                  <Text style={styles.panoramaTitle}>{TEMPLE_360.subtitle}</Text>
                  <Text style={styles.panoramaCta}>Enter Virtual Temple Tour →</Text>
                </View>
              </View>
            </Pressable>
          </View>
        </View>

        {/* 10 — Connect with SPACE Kharagpur */}
        <View style={styles.section}>
          <SectionHeader title="Connect With Us" />
          <SocialRow links={SOCIAL_LINKS} />
        </View>

        {/* 11 — Sacred Mahamantra Closing Footer */}
        <View style={styles.footer}>
          <LotusDivider compact />
          <Text style={styles.mantra}>
            Hare Krishna Hare Krishna · Krishna Krishna Hare Hare{"\n"}
            Hare Rama Hare Rama · Rama Rama Hare Hare
          </Text>
          <Text style={styles.footerCaption}>SPACE KHARAGPUR  ·  DEVOTIONAL COMMUNITY</Text>
        </View>
      </ScrollView>
    </View>
  );
}

function InspirationCard({ inspiration, width }: { inspiration: Inspiration; width: number }) {
  return (
    <ContentCard
      width={width}
      image={inspiration.photo}
      imageHeight={240}
      title={inspiration.name}
      meta={inspiration.role}
      body={inspiration.glories}
    />
  );
}

const AVATAR_SIZE = 38;

function SettingsGlyph({ color }: { color: string }) {
  return (
    <Svg
      width={21}
      height={21}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Circle cx={12} cy={12} r={3} />
      <Path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </Svg>
  );
}

const makeStyles = (homeColors: HomeColors) =>
  StyleSheet.create({
    outerCanvas: {
      flex: 1,
      backgroundColor: homeColors.canvasBackdrop,
      alignItems: "center",
    },
    screen: {
      flex: 1,
      width: "100%",
      maxWidth: HOME_MAX_WIDTH,
      backgroundColor: homeColors.background,
    },
    content: {
      paddingBottom: spacing.xxl,
    },
    headerSticky: {
      backgroundColor: homeColors.background,
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.xs + 2,
    },
    headerShadow: {
      borderRadius: 32,
      backgroundColor: homeColors.header,
      ...shadows.card,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 3,
      backgroundColor: homeColors.header,
      borderRadius: 32,
      borderWidth: 1.5,
      borderColor: homeColors.gold,
      overflow: "hidden",
    },
    headerIconButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: homeColors.headerPill,
      alignItems: "center",
      justifyContent: "center",
    },
    headerActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      flexShrink: 0,
    },
    headerText: {
      flex: 1,
      minWidth: 0,
      paddingRight: spacing.xs,
    },
    eyebrow: {
      ...typography.label,
      fontSize: 9.5,
      lineHeight: 12,
      letterSpacing: 1.3,
      color: homeColors.headerText,
      opacity: 0.78,
    },
    greeting: {
      ...typography.bannerTitle,
      fontSize: 18,
      lineHeight: 21,
      color: homeColors.headerText,
      marginTop: 1,
    },
    devoteeName: {
      ...typography.label,
      fontSize: 13,
      lineHeight: 17,
      color: homeColors.headerText,
      opacity: 0.92,
    },
    avatarRing: {
      padding: 2,
      borderRadius: (AVATAR_SIZE + 4) / 2,
      borderWidth: 1.5,
      borderColor: homeColors.gold,
      backgroundColor: homeColors.surface,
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
      fontSize: 15,
      color: homeColors.heading,
    },
    dockContainer: {
      marginTop: spacing.lg,
      marginBottom: spacing.lg,
      marginHorizontal: spacing.lg,
      backgroundColor: homeColors.surface,
      borderRadius: radii.xl - 4,
      borderWidth: 1,
      borderColor: homeColors.border,
      paddingTop: spacing.md,
      paddingBottom: spacing.md + 2,
      ...shadows.card,
    },
    dockHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: spacing.md + 2,
      marginBottom: spacing.sm + 2,
    },
    dockEyebrow: {
      ...typography.label,
      fontSize: 10.5,
      letterSpacing: 1.2,
      color: homeColors.gold,
    },
    dockHint: {
      ...typography.caption,
      fontSize: 11,
      color: homeColors.body,
    },
    quickActions: {
      paddingHorizontal: spacing.sm + 2,
      gap: spacing.xs + 2,
    },
    section: {
      marginBottom: spacing.xl,
    },
    sectionInset: {
      paddingHorizontal: spacing.lg,
    },
    pressed: {
      opacity: 0.85,
    },
    panoramaCard: {
      borderRadius: radii.xl - 4,
      overflow: "hidden",
      borderWidth: 1.5,
      borderColor: homeColors.border,
      backgroundColor: homeColors.surface,
      ...shadows.card,
    },
    panoramaMedia: {
      position: "relative",
      backgroundColor: homeColors.surfaceIce,
    },
    panoramaScrim: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
    },
    tourBadge: {
      position: "absolute",
      top: spacing.md,
      left: spacing.md,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: radii.full,
      backgroundColor: "rgba(0, 0, 0, 0.56)",
      borderWidth: 1,
      borderColor: "rgba(229, 185, 92, 0.65)",
    },
    tourBadgeText: {
      ...typography.label,
      fontSize: 10,
      letterSpacing: 1.1,
      color: "#F4D58D",
    },
    panoramaOverlay: {
      position: "absolute",
      left: spacing.lg,
      right: spacing.lg,
      bottom: spacing.md + 2,
      gap: 3,
    },
    panoramaTitle: {
      ...typography.bannerTitle,
      fontSize: 20,
      lineHeight: 25,
      color: "#FFFFFF",
    },
    panoramaCta: {
      ...typography.label,
      fontSize: 12,
      color: "#F4D58D",
    },
    footer: {
      paddingTop: spacing.sm,
      paddingBottom: spacing.xl,
      paddingHorizontal: spacing.xl,
      alignItems: "center",
    },
    mantra: {
      ...typography.verse,
      fontSize: 14.5,
      lineHeight: 23,
      color: homeColors.body,
      textAlign: "center",
    },
    footerCaption: {
      ...typography.label,
      fontSize: 10,
      letterSpacing: 1.4,
      color: homeColors.gold,
      marginTop: spacing.sm + 2,
      textAlign: "center",
    },
  });
