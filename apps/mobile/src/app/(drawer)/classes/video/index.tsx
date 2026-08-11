import { useMemo, useState } from "react";
import { Alert, FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Link } from "expo-router";
import {
  useClasses,
  useDeleteClass,
  useProfile,
  type SchoolClass,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { confirmDestructive } from "../../../../utils/confirm";
import { YoutubeSyncStatus } from "../../../../components/YoutubeSyncStatus";

const ALL_TAG = "All";
// Not a real tag — a trailing row item so the "+" chip renders inline at
// the end of the same horizontal FlatList as the tag filters, instead of
// needing a second overlapping element positioned on top of it.
const ADD_SECTION_ITEM = "__add_section__";

export default function ClassesScreen() {
  const { isAdmin } = useProfile();
  // Video tab only — audio classes come off the same YouTube channel and
  // are listed under Classes -> Audio instead.
  const { data: classes, isLoading, error } = useClasses("video");
  const [activeTag, setActiveTag] = useState(ALL_TAG);
  const deleteClass = useDeleteClass();

  const handleDelete = async (item: SchoolClass) => {
    const confirmed = await confirmDestructive(
      "Delete this class?",
      `"${item.title}" will be removed from the directory for everyone. This can't be undone.`,
    );
    if (!confirmed) return;
    deleteClass.mutate(item.id, {
      onError: (error) => {
        Alert.alert("Couldn't delete", error instanceof Error ? error.message : "Please try again.");
      },
    });
  };

  const tags = useMemo(() => {
    const unique = new Set<string>();
    for (const item of classes ?? []) {
      if (item.tag) unique.add(item.tag);
    }
    const base = [ALL_TAG, ...Array.from(unique)];
    return isAdmin ? [...base, ADD_SECTION_ITEM] : base;
  }, [classes, isAdmin]);

  const filtered = useMemo(() => {
    if (activeTag === ALL_TAG) return classes ?? [];
    return (classes ?? []).filter((item) => item.tag === activeTag);
  }, [classes, activeTag]);

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>Loading classes…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={[typography.body, { color: colors.semantic.danger }]}>Couldn't load classes.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <YoutubeSyncStatus />
      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tagList}
        contentContainerStyle={styles.tagListContent}
        data={tags}
        keyExtractor={(tag) => tag}
        renderItem={({ item: tag }) =>
          tag === ADD_SECTION_ITEM ? (
            <Link href="/classes/video/create" asChild>
              <Pressable
                style={styles.addChip}
                accessibilityRole="button"
                accessibilityLabel="Add a new class"
              >
                <Text style={styles.addChipText}>+</Text>
              </Pressable>
            </Link>
          ) : (
            <Pressable
              onPress={() => setActiveTag(tag)}
              style={[styles.tagChip, tag === activeTag && styles.tagChipActive]}
            >
              <Text style={[styles.tagChipText, tag === activeTag && styles.tagChipTextActive]}>{tag}</Text>
            </Pressable>
          )
        }
      />
      <FlatList
        style={styles.list}
        contentContainerStyle={styles.listContent}
        data={filtered}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={
          <View style={styles.centered}>
            <Text style={typography.body}>No classes in this category yet.</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            {/* flex: 1 lives on this plain View, not on the Link-wrapped
                Pressable below — on web, Link's asChild swaps in an <a>
                element, and a flex value applied through that swap didn't
                reliably stretch to fill the row (the Delete button ended up
                sitting right after the title instead of at the row's right
                edge). A plain View always flexes correctly; the
                Link/Pressable inside just fills it via width: "100%". */}
            <View style={styles.cardMainWrapper}>
              <Link href={{ pathname: "/classes/video/[classId]", params: { classId: item.id } }} asChild>
                <Pressable style={({ pressed }) => [styles.cardMain, pressed && styles.cardPressed]}>
                  <Image
                    source={{ uri: `https://img.youtube.com/vi/${item.youtube_id}/hqdefault.jpg` }}
                    style={styles.thumbnail}
                  />
                  <View style={styles.cardBody}>
                    <Text style={styles.cardTitle}>{item.title}</Text>
                    {item.tag ? <Text style={styles.cardTag}>{item.tag}</Text> : null}
                  </View>
                </Pressable>
              </Link>
            </View>
            {isAdmin ? (
              // Sibling of the Pressable above, not nested inside it — see
              // the same note on the seva list's delete button for why.
              <Pressable
                style={({ pressed }) => [styles.deleteButton, pressed && styles.deleteButtonPressed]}
                onPress={() => handleDelete(item)}
                disabled={deleteClass.isPending}
              >
                <Text style={styles.deleteButtonText}>
                  {deleteClass.isPending && deleteClass.variables === item.id ? "Deleting…" : "Delete"}
                </Text>
              </Pressable>
            ) : null}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.neutral[50],
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  tagList: {
    flexGrow: 0,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral[200],
    backgroundColor: colors.neutral[0],
  },
  tagListContent: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  tagChip: {
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.neutral[100],
    marginRight: spacing.sm,
  },
  tagChipActive: {
    backgroundColor: colors.saffron[500],
  },
  tagChipText: {
    ...typography.label,
    color: colors.neutral[600],
  },
  tagChipTextActive: {
    color: colors.neutral[0],
  },
  addChip: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.saffron[500],
    alignItems: "center",
    justifyContent: "center",
  },
  addChipText: {
    ...typography.bodyMedium,
    color: colors.neutral[0],
    lineHeight: 20,
  },
  list: {
    flex: 1,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.neutral[0],
    borderRadius: radii.md,
    overflow: "hidden",
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  cardMainWrapper: {
    flex: 1,
  },
  cardMain: {
    width: "100%",
    flexDirection: "row",
  },
  cardPressed: {
    backgroundColor: colors.neutral[100],
  },
  deleteButton: {
    alignSelf: "center",
    marginRight: spacing.md,
    backgroundColor: "rgba(224, 30, 55, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(224, 30, 55, 0.3)",
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  deleteButtonPressed: {
    backgroundColor: "rgba(224, 30, 55, 0.12)",
    borderColor: colors.semantic.danger,
  },
  deleteButtonText: {
    ...typography.label,
    color: colors.semantic.danger,
  },
  thumbnail: {
    width: 120,
    height: 90,
    backgroundColor: colors.neutral[200],
  },
  cardBody: {
    flex: 1,
    padding: spacing.md,
    justifyContent: "center",
  },
  cardTitle: {
    ...typography.bodyMedium,
    color: colors.text,
  },
  cardTag: {
    ...typography.caption,
    color: colors.neutral[500],
    marginTop: spacing.xs,
  },
});
