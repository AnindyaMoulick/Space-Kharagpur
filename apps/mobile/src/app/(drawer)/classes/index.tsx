import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Link, type Href } from "expo-router";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";

interface Tile {
  key: string;
  label: string;
  href: Href;
  color: string;
}

const TILES: Tile[] = [
  { key: "video", label: "Video", href: "/classes/video", color: "C96B1D" },
  { key: "audio", label: "Audio", href: "/classes/audio", color: "8C7222" },
];

/** Same square-tile size as the home screen's own tiles — this screen is a hub, just one level deeper. */
const TILE_SIZE = 200;

export default function ClassesHubScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.subtitle}>Watch recorded classes or listen to audio.</Text>
      <View style={styles.grid}>
        {TILES.map((tile) => (
          <Link key={tile.key} href={tile.href} asChild>
            <Pressable style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}>
              <Image
                source={{
                  uri: `https://placehold.co/400x400/${tile.color}/FFFFFF?text=${encodeURIComponent(tile.label)}`,
                }}
                style={styles.tileImage}
              />
              <Text style={styles.tileLabel}>{tile.label}</Text>
            </Pressable>
          </Link>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.neutral[50],
    padding: spacing.xl,
  },
  subtitle: {
    ...typography.body,
    color: colors.neutral[500],
    marginBottom: spacing.xl,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.lg,
  },
  tile: {
    width: TILE_SIZE,
    alignItems: "center",
  },
  tilePressed: {
    opacity: 0.7,
  },
  tileImage: {
    width: TILE_SIZE,
    height: TILE_SIZE,
    borderRadius: radii.lg,
    backgroundColor: colors.neutral[200],
  },
  tileLabel: {
    ...typography.label,
    color: colors.neutral[700],
    marginTop: spacing.sm,
    textAlign: "center",
  },
});
