import { FlatList, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useYatras } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";

export default function YatrasScreen() {
  const refreshControl = usePullToRefresh();
  const { data: yatras, isLoading, error } = useYatras();

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>Loading yatras…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={[typography.body, { color: colors.semantic.danger }]}>Couldn't load yatras.</Text>
      </View>
    );
  }

  return (
    <FlatList
      refreshControl={refreshControl}
      style={styles.list}
      contentContainerStyle={styles.listContent}
      data={yatras}
      keyExtractor={(item) => item.id}
      ListEmptyComponent={
        <View style={styles.centered}>
          <Text style={typography.body}>No yatras posted yet.</Text>
        </View>
      }
      renderItem={({ item }) => (
        <Pressable
          style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
          disabled={!item.appsheet_deep_link}
          onPress={() => item.appsheet_deep_link && Linking.openURL(item.appsheet_deep_link)}
        >
          <Text style={styles.cardTitle}>{item.name}</Text>
          {item.appsheet_deep_link ? (
            <Text style={styles.cardLink}>Register →</Text>
          ) : (
            <Text style={styles.cardLinkDisabled}>Registration link coming soon</Text>
          )}
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
    backgroundColor: colors.neutral[50],
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.huge,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  card: {
    backgroundColor: colors.neutral[0],
    borderRadius: radii.md,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  cardPressed: {
    backgroundColor: colors.neutral[100],
  },
  cardTitle: {
    ...typography.h3,
    color: colors.text,
  },
  cardLink: {
    ...typography.bodyMedium,
    color: colors.saffron[600],
    marginTop: spacing.sm,
  },
  cardLinkDisabled: {
    ...typography.caption,
    color: colors.neutral[400],
    marginTop: spacing.sm,
  },
});
