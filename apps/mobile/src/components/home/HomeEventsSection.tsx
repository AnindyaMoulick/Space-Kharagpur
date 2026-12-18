import { useMemo } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { splitHomeEvents, useHomeEvents, useProfile, type HomeEvent } from "@space-kharagpur/api";
import { radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { useHomeStyles, type HomeColors } from "../../constants/homeTheme";
import { RemoteImage } from "../homeContent/RemoteImage";
import { WordClampText } from "../homeContent/WordClampText";
import { formatDateLabel, formatTimeLabel } from "../homeContent/formParts";
import { PaisleyOrnament } from "./PaisleyOrnament";
import { SectionHeader } from "./SectionHeader";
import { SHELF_EDGE, SHELF_GAP, useShelfCardWidth } from "./Shelf";

const IMAGE_HEIGHT = 160;

/**
 * The home "Upcoming Festivals & Events" shelf: admin-added temple events,
 * with gold date pills and full-bleed framed posters.
 */
export function HomeEventsSection() {
  const styles = useHomeStyles(makeStyles);
  const { isAdmin } = useProfile();
  const { data } = useHomeEvents();
  const upcoming = useMemo(() => splitHomeEvents(data ?? []).upcoming, [data]);
  const cardWidth = useShelfCardWidth();

  if (upcoming.length === 0 && !isAdmin) return null;

  return (
    <View style={styles.section}>
      <SectionHeader
        title="Upcoming Festivals"
        href="/temple-events"
        onAdd={isAdmin ? () => router.push("/temple-events/edit") : undefined}
        addLabel="Add event"
      />
      {upcoming.length > 0 ? (
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={upcoming}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.row}
          snapToInterval={cardWidth + SHELF_GAP}
          decelerationRate="fast"
          snapToAlignment="start"
          renderItem={({ item }) => <HomeEventCard event={item} width={cardWidth} />}
        />
      ) : (
        <Pressable
          onPress={() => router.push("/temple-events/edit")}
          style={({ pressed }) => [styles.emptyCard, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.emptyText}>No upcoming events – tap + to add</Text>
        </Pressable>
      )}
    </View>
  );
}

export function eventWhen(event: HomeEvent): string {
  return event.event_time
    ? `${formatDateLabel(event.event_date)} · ${formatTimeLabel(event.event_time)}`
    : formatDateLabel(event.event_date);
}

export function HomeEventCard({ event, width }: { event: HomeEvent; width?: number }) {
  const styles = useHomeStyles(makeStyles);
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/temple-events/[id]", params: { id: event.id } })}
      style={({ pressed }) => [styles.card, width !== undefined && { width }, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${eventWhen(event)}. See event`}
    >
      {event.image_url ? (
        <View style={styles.imageWrap}>
          <RemoteImage uri={event.image_url} style={styles.image} />
        </View>
      ) : (
        <View style={[styles.image, styles.noImage]}>
          <PaisleyOrnament corner="tl" size={76} color="#FFFFFF" opacity={0.16} />
          <PaisleyOrnament corner="br" size={76} color="#FFFFFF" opacity={0.16} />
          <Text style={styles.noImageTitle} numberOfLines={3}>
            {event.title}
          </Text>
        </View>
      )}
      <View style={styles.body}>
        <View style={styles.datePill}>
          <Text style={styles.dateText} numberOfLines={1}>
            {eventWhen(event)}
          </Text>
        </View>
        <Text style={styles.title} numberOfLines={2}>
          {event.title}
        </Text>
        <WordClampText style={styles.description}>{event.short_description}</WordClampText>
        <View style={styles.footerRow}>
          <Text style={styles.footer}>Explore Festival →</Text>
        </View>
      </View>
    </Pressable>
  );
}

const makeStyles = (homeColors: HomeColors) =>
  StyleSheet.create({
    section: {
      marginBottom: spacing.xl,
    },
    row: {
      paddingHorizontal: SHELF_EDGE,
      gap: SHELF_GAP,
    },
    pressed: {
      opacity: 0.88,
    },
    card: {
      backgroundColor: homeColors.surface,
      borderRadius: radii.xl - 4,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: homeColors.border,
      ...shadows.card,
    },
    imageWrap: {
      borderBottomWidth: 1,
      borderBottomColor: homeColors.border,
    },
    image: {
      width: "100%",
      height: IMAGE_HEIGHT,
    },
    noImage: {
      backgroundColor: homeColors.accent,
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.lg,
      overflow: "hidden",
    },
    noImageTitle: {
      ...typography.bannerTitle,
      color: homeColors.onAccent,
      textAlign: "center",
    },
    body: {
      padding: spacing.lg,
      gap: spacing.xs + 2,
    },
    datePill: {
      alignSelf: "flex-start",
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: radii.full,
      backgroundColor: homeColors.goldSoft,
    },
    dateText: {
      ...typography.label,
      fontSize: 11,
      color: homeColors.gold,
    },
    title: {
      ...typography.bannerTitle,
      fontSize: 20,
      lineHeight: 26,
      color: homeColors.heading,
    },
    description: {
      ...typography.body,
      fontSize: 14,
      lineHeight: 21,
      color: homeColors.body,
    },
    footerRow: {
      alignItems: "flex-end",
      marginTop: spacing.xs,
    },
    footer: {
      ...typography.label,
      fontSize: 12.5,
      color: homeColors.accent,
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
  });
