import { useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { router } from "expo-router";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { splitAnnouncements, useAnnouncements, useProfile, type Announcement } from "@space-kharagpur/api";
import { fontFamily, radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { useHomeColors, useHomeStyles, type HomeColors } from "../../constants/homeTheme";
import { RemoteImage } from "../homeContent/RemoteImage";
import { shadeForWhiteText } from "../../utils/color";
import { SectionHeader } from "./SectionHeader";

/** Wide 16:9 card. Tall posters are cropped here and shown whole on tap. */
const ASPECT = 16 / 9;
const CARD_RADIUS = 20;
/** Title size on a typical phone (card about 361 px wide), scaled with the card. */
const TITLE_SIZE = 32;
const TITLE_SIZE_AT_WIDTH = 361;
/** Long titles shrink to about this size before ending in "…". */
const TITLE_MIN_SIZE = 22;

/**
 * The home "Announcements" section: heading with See All (and "+" for
 * admins), then a paging carousel of current announcements with dots.
 * Newest first; announcements past their "Show until" date drop off.
 *
 * Nothing at all for devotees when there are no current announcements; a
 * small prompt card for admins.
 */
export function AnnouncementsSection() {
  const styles = useHomeStyles(makeStyles);
  const { isAdmin } = useProfile();
  const { data } = useAnnouncements();
  const current = useMemo(() => splitAnnouncements(data ?? []).current, [data]);

  if (current.length === 0 && !isAdmin) return null;

  return (
    <View style={styles.section}>
      <SectionHeader
        title="Announcements"
        href="/announcements"
        onAdd={isAdmin ? () => router.push("/announcements/edit") : undefined}
        addLabel="Add announcement"
      />
      {current.length > 0 ? (
        <Carousel items={current} />
      ) : (
        <Pressable
          onPress={() => router.push("/announcements/edit")}
          style={({ pressed }) => [styles.emptyCard, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.emptyText}>No announcements yet – tap + to add</Text>
        </Pressable>
      )}
    </View>
  );
}

/**
 * Paging (not free scrolling): an announcement is a whole unit, so a
 * half-scrolled position is never a useful place to stop.
 */
function Carousel({ items }: { items: readonly Announcement[] }) {
  const styles = useHomeStyles(makeStyles);
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const cardWidth = width - spacing.lg * 2;
  const cardHeight = cardWidth / ASPECT;
  const titleSize = Math.round(Math.min(40, Math.max(26, (cardWidth * TITLE_SIZE) / TITLE_SIZE_AT_WIDTH)));

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / width);
    if (next !== index) setIndex(next);
  };

  return (
    <View>
      <FlatList
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        data={items as Announcement[]}
        keyExtractor={(item) => item.id}
        onScroll={onScroll}
        scrollEventThrottle={16}
        renderItem={({ item }) => (
          <View style={[styles.page, { width }]}>
            <AnnouncementCard item={item} width={cardWidth} height={cardHeight} titleSize={titleSize} />
          </View>
        )}
      />
      {items.length > 1 ? (
        <View style={styles.dots}>
          {items.map((item, i) => (
            <View key={item.id} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function AnnouncementCard({
  item,
  width,
  height,
  titleSize,
}: {
  item: Announcement;
  width: number;
  height: number;
  titleSize: number;
}) {
  const styles = useHomeStyles(makeStyles);
  const homeColors = useHomeColors();
  const imageUrl = item.image_url;
  const title = item.title?.trim() ?? "";

  if (imageUrl) {
    // The image fills the card (cover). Tapping opens the whole poster,
    // uncropped, with pinch-to-zoom. A title, only if the admin entered
    // one, sits at the bottom on a soft dark gradient.
    const gradientId = `announcementScrim-${item.id}`;
    return (
      <Pressable
        onPress={() => router.push({ pathname: "/image-viewer", params: { uri: imageUrl, title } })}
        accessibilityRole="imagebutton"
        accessibilityLabel={title ? `${title}, open full poster` : "Announcement poster, open full poster"}
        style={({ pressed }) => [styles.shadow, { width, height }, pressed && styles.pressed]}
      >
        <View style={styles.clip}>
          <RemoteImage uri={imageUrl} contentFit="cover" style={StyleSheet.absoluteFill} />
          {title ? (
            <>
              <Svg style={styles.scrim} width="100%" height="60%" pointerEvents="none">
                <Defs>
                  <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor="#000000" stopOpacity="0" />
                    <Stop offset="1" stopColor="#000000" stopOpacity="0.65" />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gradientId})`} />
              </Svg>
              <Text
                style={[
                  styles.imageTitle,
                  { fontSize: Math.round(titleSize * 0.66), lineHeight: Math.round(titleSize * 0.84) },
                ]}
                numberOfLines={2}
                ellipsizeMode="tail"
              >
                {title}
              </Text>
            </>
          ) : null}
        </View>
      </Pressable>
    );
  }

  // Text only: the admin's colour (or the theme accent), darkened if needed
  // so the white title always meets WCAG AA. Tapping opens See All, where
  // the full text shows.
  const background = shadeForWhiteText(item.card_color ?? homeColors.accent);
  const label = title || item.text?.trim() || "Announcement";
  return (
    <Pressable
      onPress={() => router.push("/announcements")}
      accessibilityRole="button"
      accessibilityLabel={[title, item.text].filter(Boolean).join(". ") || "Announcement"}
      style={({ pressed }) => [styles.shadow, { width, height }, pressed && styles.pressed]}
    >
      <View style={[styles.clip, styles.textCard, { backgroundColor: background }]}>
        <Text
          style={[styles.textTitle, { fontSize: titleSize, lineHeight: Math.round(titleSize * 1.2) }]}
          numberOfLines={2}
          ellipsizeMode="tail"
          adjustsFontSizeToFit
          minimumFontScale={TITLE_MIN_SIZE / titleSize}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

const makeStyles = (homeColors: HomeColors) =>
  StyleSheet.create({
    section: {
      // 24 px from the dots (or card) to the next section.
      marginBottom: spacing.xl,
    },
    page: {
      paddingHorizontal: spacing.lg,
    },
    pressed: {
      opacity: 0.88,
    },
    // The shadow sits on an outer view and the inner one clips to the
    // rounded corners (overflow: hidden would cut the shadow off on iOS).
    shadow: {
      borderRadius: CARD_RADIUS,
      backgroundColor: homeColors.surface,
      ...shadows.card,
    },
    clip: {
      flex: 1,
      borderRadius: CARD_RADIUS,
      overflow: "hidden",
    },
    textCard: {
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.xl,
    },
    textTitle: {
      fontFamily: fontFamily.bold,
      color: "#FFFFFF",
      textAlign: "center",
    },
    scrim: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
    },
    imageTitle: {
      position: "absolute",
      left: spacing.xl,
      right: spacing.xl,
      bottom: spacing.lg,
      fontFamily: fontFamily.bold,
      color: "#FFFFFF",
    },
    emptyCard: {
      marginHorizontal: spacing.lg,
      padding: spacing.lg,
      borderRadius: radii.lg,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: homeColors.border,
      backgroundColor: homeColors.surface,
    },
    emptyText: {
      ...typography.body,
      color: homeColors.body,
      textAlign: "center",
    },
    dots: {
      flexDirection: "row",
      justifyContent: "center",
      gap: spacing.xs + 2,
      // 12 px below the card.
      marginTop: spacing.md,
    },
    dot: {
      width: 7,
      height: 7,
      borderRadius: radii.full,
      backgroundColor: homeColors.accentSoft,
    },
    dotActive: {
      backgroundColor: homeColors.accent,
      width: 18,
    },
  });
