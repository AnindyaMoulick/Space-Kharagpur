import { useMemo } from "react";
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Link } from "expo-router";
import { formatDevoteeDisplayName, useProfile, useTodayDarshans, type Darshan } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { QUICK_ACTIONS, INSPIRATIONS, MEDIA_LINKS } from "../../constants/home";
import { sortBySlot } from "../../constants/darshan";
import { DarshanImage } from "../../components/darshan/DarshanImage";
import { SlotBadge } from "../../components/darshan/SlotBadge";

const CIRCLE_SIZE = 50;

export default function HomeScreen() {
  const { isAdmin, devotee } = useProfile();
  const { data: todayDarshans } = useTodayDarshans();

  const actions = QUICK_ACTIONS.filter((action) => !action.adminOnly || isAdmin);

  const heroDarshan = useMemo(() => {
    const sorted = sortBySlot(todayDarshans ?? []);
    if (sorted.length === 0) return null;
    return sorted.reduce((latest, d) => (d.created_at > latest.created_at ? d : latest), sorted[0] as Darshan);
  }, [todayDarshans]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.greeting}>
        {devotee ? `Hare Krishna, ${formatDevoteeDisplayName(devotee)}` : "Hare Krishna"}
      </Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.actionsRow}>
        {actions.map((action) => (
          <Link key={action.key} href={action.href} asChild>
            <Pressable style={styles.actionItem}>
              <View style={[styles.actionCircle, { backgroundColor: `#${action.color}` }]}>
                <Text style={styles.actionIcon}>{action.icon}</Text>
              </View>
              <Text style={styles.actionLabel} numberOfLines={1}>
                {action.label}
              </Text>
            </Pressable>
          </Link>
        ))}
      </ScrollView>

      <Text style={styles.sectionTitle}>Daily Darshan</Text>
      <Link href="/darshan" asChild>
        <Pressable style={styles.darshanCard}>
          {heroDarshan ? (
            <>
              <DarshanImage darshan={heroDarshan} style={StyleSheet.absoluteFill} />
              <SlotBadge slot={heroDarshan.slot} style={styles.darshanBadge} />
            </>
          ) : (
            <View style={styles.darshanEmpty}>
              <Text style={styles.darshanEmptyIcon}>🙏</Text>
              <Text style={styles.darshanEmptyText}>Nothing published for today yet — check back soon.</Text>
            </View>
          )}
        </Pressable>
      </Link>

      <Text style={styles.sectionTitle}>Our Inspiration</Text>
      {INSPIRATIONS.map((person) => (
        <View key={person.key} style={styles.inspirationCard}>
          <Image source={{ uri: person.photoUrl }} style={styles.inspirationPhoto} />
          <View style={styles.inspirationBody}>
            <Text style={styles.inspirationName}>{person.name}</Text>
            <Text style={styles.inspirationRole}>{person.role}</Text>
            <Text style={styles.inspirationGlories}>{person.glories}</Text>
          </View>
        </View>
      ))}

      <Text style={styles.sectionTitle}>Our Medium</Text>
      {MEDIA_LINKS.map((link) => (
        <Pressable
          key={link.key}
          style={({ pressed }) => [styles.mediaLink, pressed && styles.mediaLinkPressed]}
          onPress={() => Linking.openURL(link.url)}
        >
          <Text style={styles.mediaLinkIcon}>{link.icon}</Text>
          <Text style={styles.mediaLinkLabel}>{link.label}</Text>
          <Text style={styles.mediaLinkArrow}>→</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.neutral[50],
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.huge,
  },
  greeting: {
    ...typography.bodyMedium,
    color: colors.text,
    marginBottom: spacing.lg,
  },
  actionsRow: {
    flexDirection: "row",
    marginBottom: spacing.xl,
  },
  actionItem: {
    width: CIRCLE_SIZE + spacing.md,
    alignItems: "center",
    marginRight: spacing.sm,
  },
  actionCircle: {
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    borderRadius: CIRCLE_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  actionIcon: {
    fontSize: 22,
  },
  actionLabel: {
    ...typography.caption,
    color: colors.neutral[600],
    marginTop: spacing.xs,
    textAlign: "center",
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.text,
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
  darshanCard: {
    height: 220,
    borderRadius: radii.xl,
    overflow: "hidden",
    backgroundColor: colors.neutral[200],
    justifyContent: "flex-end",
    padding: spacing.lg,
  },
  darshanBadge: {},
  darshanEmpty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  darshanEmptyIcon: {
    fontSize: 32,
  },
  darshanEmptyText: {
    ...typography.body,
    color: colors.neutral[500],
    textAlign: "center",
    paddingHorizontal: spacing.xl,
  },
  inspirationCard: {
    flexDirection: "row",
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.md,
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  inspirationPhoto: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.neutral[200],
  },
  inspirationBody: {
    flex: 1,
  },
  inspirationName: {
    ...typography.bodyMedium,
    color: colors.text,
  },
  inspirationRole: {
    ...typography.caption,
    color: colors.saffron[600],
    marginTop: 2,
  },
  inspirationGlories: {
    ...typography.caption,
    color: colors.neutral[600],
    marginTop: spacing.xs,
    lineHeight: 18,
  },
  mediaLink: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.md,
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  mediaLinkPressed: {
    backgroundColor: colors.neutral[100],
  },
  mediaLinkIcon: {
    fontSize: 20,
  },
  mediaLinkLabel: {
    ...typography.bodyMedium,
    color: colors.text,
    flex: 1,
  },
  mediaLinkArrow: {
    ...typography.body,
    color: colors.neutral[400],
  },
});
