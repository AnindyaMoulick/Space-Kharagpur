import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Link } from "expo-router";
import { radii, spacing, typography } from "@space-kharagpur/ui";
import { useThemedStyles } from "../../theme/ThemeProvider";
import type { AppTheme } from "../../theme/themes";

/** Two-tab switch (Current / Past, Upcoming / Past). */
export function TabSwitch<T extends string>({
  value,
  tabs,
  onChange,
}: {
  value: T;
  tabs: readonly { key: T; label: string }[];
  onChange: (key: T) => void;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.tabs} accessibilityRole="tablist">
      {tabs.map((tab) => {
        const active = tab.key === value;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onChange(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[styles.tab, active && styles.tabActive]}
          >
            <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** "⋮" button that offers Edit / Delete. */
export function AdminMenuButton({ label, onEdit, onDelete }: { label: string; onEdit: () => void; onDelete: () => void }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={() =>
        Alert.alert(label, undefined, [
          { text: "Edit", onPress: onEdit },
          { text: "Delete", style: "destructive", onPress: onDelete },
          { text: "Cancel", style: "cancel" },
        ])
      }
      accessibilityRole="button"
      accessibilityLabel={`More options for ${label}`}
      hitSlop={6}
      style={({ pressed }) => [styles.menu, pressed && { opacity: 0.6 }]}
    >
      <Text style={styles.menuGlyph}>⋮</Text>
    </Pressable>
  );
}

/** Same top-right home shortcut the other sections carry. */
export function HomeShortcut() {
  return (
    <Link href="/" asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Go to home"
        style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", marginRight: spacing.md }}
      >
        <Text style={{ fontSize: 16 }}>🏠</Text>
      </Pressable>
    </Link>
  );
}

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    tabs: {
      flexDirection: "row",
      marginHorizontal: spacing.lg,
      marginVertical: spacing.md,
      padding: 4,
      borderRadius: radii.full,
      backgroundColor: t.surfaceMuted,
    },
    tab: {
      flex: 1,
      minHeight: 40,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radii.full,
    },
    tabActive: {
      backgroundColor: t.accent,
    },
    tabText: {
      ...typography.bodyMedium,
      fontSize: 14,
      color: t.text,
    },
    tabTextActive: {
      color: t.buttonText,
    },
    menu: {
      width: 44,
      height: 44,
      alignItems: "center",
      justifyContent: "center",
    },
    menuGlyph: {
      fontSize: 22,
      lineHeight: 26,
      color: t.text,
    },
  });
