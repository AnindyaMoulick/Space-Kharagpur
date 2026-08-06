import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Link, type Href } from "expo-router";
import { formatDevoteeDisplayName, useProfile } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";

interface Tile {
  key: string;
  label: string;
  href: Href;
  /** Hex without '#' — used for the placeholder image background until real icons are provided. */
  color: string;
}

const BASE_TILES: Tile[] = [
  { key: "seva", label: "Seva", href: "/seva", color: "E67E22" },
  { key: "classes", label: "Classes", href: "/classes", color: "C96B1D" },
  { key: "notifications", label: "Notifications", href: "/notifications", color: "D4AF37" },
  { key: "yatras", label: "Yatras", href: "/yatras", color: "A8591A" },
  { key: "devotees", label: "Devotees", href: "/devotees", color: "8C7222" },
  { key: "profile", label: "Profile", href: "/profile", color: "655749" },
];

const ADMIN_TILE: Tile = { key: "approvals", label: "Approvals", href: "/approvals", color: "4F2B0D" };

/** Every home-screen tile is this exact square size, so the grid stays uniform regardless of label length. */
const TILE_SIZE = 200;

export default function HomeScreen() {
  const { isAdmin, devotee } = useProfile();
  const tiles = isAdmin ? [...BASE_TILES, ADMIN_TILE] : BASE_TILES;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.greeting}>
        {devotee ? `Hare Krishna, ${formatDevoteeDisplayName(devotee)}` : "Hare Krishna"}
      </Text>
      {devotee ? <Text style={styles.email}>{devotee.email}</Text> : null}
      <Text style={styles.subtitle}>What would you like to do?</Text>

      <View style={styles.grid}>
        {tiles.map((tile) => (
          <IconTile key={tile.key} tile={tile} />
        ))}
      </View>
    </ScrollView>
  );
}

function IconTile({ tile }: { tile: Tile }) {
  return (
    <Link href={tile.href} asChild>
      <Pressable style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}>
        <Image
          source={{ uri: `https://placehold.co/400x400/${tile.color}/FFFFFF?text=${encodeURIComponent(tile.label)}` }}
          style={styles.tileImage}
        />
        <Text style={styles.tileLabel} numberOfLines={1}>
          {tile.label}
        </Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.neutral[50],
  },
  content: {
    padding: spacing.xl,
  },
  greeting: {
    ...typography.h1,
    color: colors.text,
  },
  email: {
    ...typography.caption,
    color: colors.neutral[500],
    marginTop: spacing.xs,
  },
  subtitle: {
    ...typography.body,
    color: colors.neutral[500],
    marginTop: spacing.xs,
    marginBottom: spacing.xl,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-start",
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
