import { useMemo } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { splitHomeEvents, useHomeEvents, useProfile, type HomeEvent } from "@space-kharagpur/api";
import { radii, shadows, spacing, typography } from "@space-kharagpur/ui";
import { useHomeStyles, type HomeColors } from "../../constants/homeTheme";
import { RemoteImage } from "../homeContent/RemoteImage";
import { WordClampText } from "../homeContent/WordClampText";
import { formatDateLabel, formatTimeLabel } from "../homeContent/formParts";
import { SectionHeader } from "./SectionHeader";
import { SHELF_EDGE, SHELF_GAP, useShelfCardWidth } from "./Shelf";

const IMAGE_HEIGHT = 150;

/**
 * The home "Events" shelf: admin-added events, upcoming only, soonest first.
 * (Not the Vaishnava calendar behind the "Events" tile.) Hidden for devotees
 * when nothing is upcoming; admins see a prompt card.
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
        title="Events"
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

/**
 * Image on top (or a theme-coloured panel with the title when there is no
 * image), bold title, two-line description cut at a word, "See Event →".
 */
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
        <RemoteImage uri={event.image_url} style={styles.image} />
      ) : (
        <View style={[styles.image, styles.noImage]}>
          <Text style={styles.noImageTitle} numberOfLines={3}>
            {event.title}
          </Text>
        </View>
      )}
      <Text style={styles.title} numberOfLines={2}>
        {event.title}
      </Text>
      <WordClampText style={styles.description}>{event.short_description}</WordClampText>
      <Text style={styles.footer}>See Event →</Text>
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
      opacity: 0.85,
    },
    card: {
      backgroundColor: homeColors.surface,
      borderRadius: radii.lg,
      padding: spacing.lg,
      gap: spacing.xs,
      borderWidth: 1,
      borderColor: homeColors.border,
      ...shadows.card,
    },
    image: {
      width: "100%",
      height: IMAGE_HEIGHT,
      borderRadius: radii.md,
      marginBottom: spacing.sm,
    },
    noImage: {
      backgroundColor: homeColors.accent,
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.lg,
    },
    noImageTitle: {
      ...typography.bannerTitle,
      color: homeColors.surface,
      textAlign: "center",
    },
    title: {
      ...typography.cardTitle,
      color: homeColors.heading,
    },
    description: {
      ...typography.body,
      color: homeColors.body,
    },
    footer: {
      ...typography.label,
      fontSize: 13,
      color: homeColors.accent,
      alignSelf: "flex-end",
      marginTop: spacing.sm,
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
