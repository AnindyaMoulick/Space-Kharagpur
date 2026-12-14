import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useDeleteHomeEvent, useHomeEvents, useProfile } from "@space-kharagpur/api";
import { radii, spacing, typography } from "@space-kharagpur/ui";
import { useThemedStyles } from "../../../theme/ThemeProvider";
import type { AppTheme } from "../../../theme/themes";
import { RemoteImage } from "../../../components/homeContent/RemoteImage";
import { FormButton } from "../../../components/homeContent/formParts";
import { eventWhen } from "../../../components/home/HomeEventsSection";
import { confirmDestructive } from "../../../utils/confirm";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";

/** Event detail: image (tap to zoom), title, date/time, full description. */
export default function HomeEventDetailScreen() {
  const refreshControl = usePullToRefresh();
  const styles = useThemedStyles(makeStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isAdmin } = useProfile();
  const { data, isLoading } = useHomeEvents();
  const remove = useDeleteHomeEvent();
  const event = data?.find((e) => e.id === id);

  if (!event) {
    return (
      <View style={styles.centered}>
        <Text style={styles.message}>{isLoading ? "Loading…" : "This event couldn't be found. It may have been deleted."}</Text>
      </View>
    );
  }

  // Blank lines separate paragraphs; single line breaks stay inside one.
  const paragraphs = event.full_description.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

  const onDelete = async () => {
    const ok = await confirmDestructive("Delete event?", "It will be removed for everyone. This can't be undone.");
    if (!ok) return;
    remove.mutate(event, {
      onSuccess: () => router.back(),
      onError: (e) => Alert.alert("Couldn't delete", e instanceof Error ? e.message : String(e)),
    });
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} refreshControl={refreshControl}>
      {event.image_url ? (
        <Pressable
          onPress={() => router.push({ pathname: "/image-viewer", params: { uri: event.image_url as string, title: event.title } })}
          accessibilityRole="imagebutton"
          accessibilityLabel={`${event.title} image, open full screen`}
        >
          <RemoteImage uri={event.image_url} style={styles.image} />
        </Pressable>
      ) : null}
      <View style={styles.body}>
        <Text style={styles.title} accessibilityRole="header">
          {event.title}
        </Text>
        <Text style={styles.when}>{eventWhen(event)}</Text>
        {paragraphs.map((p, i) => (
          <Text key={i} style={styles.paragraph}>
            {p}
          </Text>
        ))}
        {isAdmin ? (
          <View style={styles.adminRow}>
            <FormButton
              title="Edit"
              variant="outline"
              onPress={() => router.push({ pathname: "/temple-events/edit", params: { id: event.id } })}
            />
            <FormButton title="Delete" variant="danger" onPress={onDelete} loading={remove.isPending} />
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: t.background,
    },
    content: {
      paddingBottom: spacing.xxxl,
    },
    image: {
      width: "100%",
      aspectRatio: 16 / 10,
    },
    body: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.lg,
      gap: spacing.md,
    },
    title: {
      ...typography.h2,
      color: t.text,
    },
    when: {
      ...typography.bodyMedium,
      color: t.accent,
    },
    paragraph: {
      ...typography.body,
      fontSize: 16,
      lineHeight: 26,
      color: t.text,
    },
    adminRow: {
      flexDirection: "row",
      gap: spacing.md,
      marginTop: spacing.xl,
    },
    centered: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.xl,
      backgroundColor: t.background,
      borderRadius: radii.lg,
    },
    message: {
      ...typography.body,
      color: t.textSecondary,
      textAlign: "center",
    },
  });
