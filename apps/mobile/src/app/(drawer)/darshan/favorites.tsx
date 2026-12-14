import { Dimensions, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useFavoriteDarshans, useProfile, type Darshan } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { DarshanThumb } from "../../../components/darshan/DarshanImage";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";

const COLUMNS = 3;
const GAP = spacing.sm;
const TILE_SIZE = (Dimensions.get("window").width - spacing.lg * 2 - GAP * (COLUMNS - 1)) / COLUMNS;

export default function DarshanFavoritesScreen() {
  const refreshControl = usePullToRefresh();
  const { devotee } = useProfile();
  const { data, isLoading, error } = useFavoriteDarshans(devotee?.id);

  const openViewer = (darshan: Darshan) => {
    router.push({ pathname: "/darshan/[id]", params: { id: darshan.id, context: "favorites" } });
  };

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>Loading favorites…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={[typography.body, { color: colors.semantic.danger }]}>Couldn't load favorites.</Text>
      </View>
    );
  }

  if (!data || data.length === 0) {
    return (
      <View style={styles.centered}>
        <Text style={styles.emptyIcon}>🤍</Text>
        <Text style={typography.body}>No favorites yet — tap the heart on a Darshan to save it here.</Text>
      </View>
    );
  }

  return (
    <FlatList
      refreshControl={refreshControl}
      data={data}
      numColumns={COLUMNS}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.grid}
      columnWrapperStyle={{ gap: GAP }}
      ItemSeparatorComponent={() => <View style={{ height: GAP }} />}
      renderItem={({ item }) => (
        <Pressable style={styles.tile} onPress={() => openViewer(item)}>
          <DarshanThumb darshan={item} style={styles.tileImage} />
          <Text style={styles.tileDate}>{item.darshan_date}</Text>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xxl,
    gap: spacing.md,
    backgroundColor: colors.neutral[50],
  },
  emptyIcon: {
    fontSize: 40,
  },
  grid: {
    padding: spacing.lg,
    backgroundColor: colors.neutral[50],
    flexGrow: 1,
    paddingBottom: spacing.huge,
  },
  tile: {
    width: TILE_SIZE,
  },
  tileImage: {
    width: TILE_SIZE,
    height: TILE_SIZE,
    borderRadius: radii.sm,
    backgroundColor: colors.neutral[200],
  },
  tileDate: {
    ...typography.caption,
    color: colors.neutral[500],
    marginTop: 2,
  },
});
