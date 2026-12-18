import { useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { router } from "expo-router";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { splitAnnouncements, useAnnouncements, useProfile, type Announcement } from "@space-kharagpur/api";
import { fontFamily, radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { useHomeColors, useHomeStyles, useHomeWidth, type HomeColors } from "../../constants/homeTheme";
import { RemoteImage } from "../homeContent/RemoteImage";
import { shadeForWhiteText } from "../../utils/color";
import { PaisleyOrnament } from "./PaisleyOrnament";
import { SectionHeader } from "./SectionHeader";

const ASPECT = 16 / 9;
const CARD_RADIUS = 20;
const TITLE_SIZE = 30;
const TITLE_SIZE_AT_WIDTH = 361;
const TITLE_MIN_SIZE = 20;

/**
 * The home "Announcements" section: editorial temple header with See All
 * (and "+" for admins), then a paging carousel of current announcements.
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

function Carousel({ items }: { items: readonly Announcement[] }) {
  const styles = useHomeStyles(makeStyles);
  const width = useHomeWidth();
  const [index, setIndex] = useState(0);
  const cardWidth = width - spacing.lg * 2;
  const cardHeight = Math.round(cardWidth / ASPECT);
  const titleSize = Math.round(Math.min(36, Math.max(24, (cardWidth * TITLE_SIZE) / TITLE_SIZE_AT_WIDTH)));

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
              <Svg style={styles.scrim} width="100%" height="62%" pointerEvents="none">
                <Defs>
                  <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor="#000000" stopOpacity="0" />
                    <Stop offset="1" stopColor="#000000" stopOpacity="0.72" />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gradientId})`} />
              </Svg>
              <Text
                style={[
                  styles.imageTitle,
                  { fontSize: Math.round(titleSize * 0.68), lineHeight: Math.round(titleSize * 0.86) },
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
        <PaisleyOrnament corner="tl" size={88} color="#FFFFFF" opacity={0.14} />
        <PaisleyOrnament corner="br" size={88} color="#FFFFFF" opacity={0.14} />
        <View style={styles.noticePill}>
          <Text style={styles.noticePillText}>TEMPLE NOTICE</Text>
        </View>
        <Text
          style={[styles.textTitle, { fontSize: titleSize, lineHeight: Math.round(titleSize * 1.18) }]}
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
      marginBottom: spacing.xl,
    },
    page: {
      paddingHorizontal: spacing.lg,
    },
    pressed: {
      opacity: 0.9,
    },
    shadow: {
      borderRadius: CARD_RADIUS,
      backgroundColor: homeColors.surface,
      borderWidth: 1,
      borderColor: homeColors.border,
      ...shadows.card,
    },
    clip: {
      flex: 1,
      borderRadius: CARD_RADIUS - 1,
      overflow: "hidden",
    },
    textCard: {
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.xl,
      gap: spacing.sm,
    },
    noticePill: {
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: radii.full,
      backgroundColor: "rgba(255,255,255,0.18)",
    },
    noticePillText: {
      ...typography.label,
      fontSize: 10,
      letterSpacing: 1.2,
      color: "#FFFFFF",
    },
    textTitle: {
      fontFamily: fontFamily.display,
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
      left: spacing.lg,
      right: spacing.lg,
      bottom: spacing.md + 2,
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
      marginTop: spacing.md,
    },
    dot: {
      width: 7,
      height: 7,
      borderRadius: radii.full,
      backgroundColor: homeColors.accentSoft,
    },
    dotActive: {
      backgroundColor: homeColors.gold,
      width: 20,
    },
  });
