import { useMemo, useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { safeDevoteeName, useDevotees, type Devotee } from "@space-kharagpur/api";
import { colors, spacing, typography } from "@space-kharagpur/ui";
import { dash, PersonRow, yatraStyles } from "./shared";

/** Search the devotee directory (name, mobile, email) and pick one. */
export function DevoteePickerModal({
  visible,
  title,
  excludeIds,
  onPick,
  onClose,
}: {
  visible: boolean;
  title: string;
  excludeIds?: ReadonlySet<string>;
  onPick: (devotee: Devotee) => void;
  onClose: () => void;
}) {
  const { data: devotees } = useDevotees();
  const [query, setQuery] = useState("");

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (devotees ?? [])
      .filter((d) => !d.removed_at && !excludeIds?.has(d.id))
      .filter(
        (d) =>
          !q ||
          safeDevoteeName(d).toLowerCase().includes(q) ||
          (d.mobile ?? "").includes(q) ||
          d.email.toLowerCase().includes(q),
      )
      .slice(0, 100);
  }, [devotees, query, excludeIds]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={yatraStyles.modalBackdrop} onPress={onClose}>
        <Pressable style={[yatraStyles.modalSheet, styles.sheet]} onPress={() => undefined}>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
              <Text style={styles.close}>Close</Text>
            </Pressable>
          </View>
          <TextInput
            style={[yatraStyles.search, { marginHorizontal: spacing.lg }]}
            value={query}
            onChangeText={setQuery}
            placeholder="Search name, mobile or email"
            placeholderTextColor={colors.neutral[400]}
            autoFocus
          />
          <FlatList
            data={results}
            keyExtractor={(d) => d.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}
            ListEmptyComponent={<Text style={yatraStyles.muted}>No devotee matches.</Text>}
            renderItem={({ item }) => (
              <PersonRow
                person={{ name: safeDevoteeName(item), avatarUrl: item.avatar_url }}
                detail={`${item.gender === "male" ? "Male" : item.gender === "female" ? "Female" : dash(null)} · ${dash(item.mobile)}`}
                onPress={() => {
                  setQuery("");
                  onPick(item);
                }}
              />
            )}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { height: "85%" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing.lg,
  },
  title: { ...typography.h3, color: colors.text },
  close: { ...typography.bodyMedium, color: colors.saffron[600] },
});
