import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { spacing, typography } from "@space-kharagpur/ui";
import { THEMES, type AppTheme } from "../../theme/themes";
import { useSetTheme, useTheme, useThemedStyles } from "../../theme/ThemeProvider";
import { NotificationHealth } from "../../components/NotificationHealth";

/**
 * Settings, opened from the gear in the home header. "Theme of the App":
 * a coloured section bar, then one row per theme with a radio on the right.
 * Choosing a row recolours the whole app at once and is remembered on the
 * phone and on the devotee's profile.
 */
export default function SettingsScreen() {
  const theme = useTheme();
  const setTheme = useSetTheme();
  const styles = useThemedStyles(makeStyles);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <NotificationHealth />
      <Text style={[styles.sectionBar, { marginTop: spacing.lg }]} accessibilityRole="header">
        Theme of the App
      </Text>
      <View accessibilityRole="radiogroup">
        {THEMES.map((t, index) => {
          const selected = t.id === theme.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => setTheme(t.id)}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={`${t.name}${t.dark ? ", dark" : ""}`}
              style={({ pressed }) => [
                styles.row,
                index < THEMES.length - 1 && styles.rowDivider,
                pressed && styles.rowPressed,
              ]}
            >
              <Swatch theme={t} />
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{t.name}</Text>
                <Text style={styles.rowMeta}>{t.dark ? "Dark" : "Light"}</Text>
              </View>
              <View style={[styles.radio, selected && styles.radioOn]}>
                {selected ? <View style={styles.radioDot} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.note}>Your choice is saved on this phone and on your profile.</Text>
    </ScrollView>
  );
}

/** A small preview of a theme: its header colour over its background. */
function Swatch({ theme: t }: { theme: AppTheme }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={[styles.swatch, { backgroundColor: t.background }]}>
      <View style={[styles.swatchTop, { backgroundColor: t.header }]} />
      <View style={[styles.swatchBar, { backgroundColor: t.section }]} />
    </View>
  );
}

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: t.background },
    content: { paddingBottom: spacing.huge },
    sectionBar: {
      ...typography.bodyMedium,
      backgroundColor: t.section,
      color: t.sectionText,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      backgroundColor: t.background,
    },
    rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.divider },
    rowPressed: { backgroundColor: t.surfaceMuted },
    rowText: { flex: 1 },
    rowTitle: { ...typography.body, color: t.text },
    rowMeta: { ...typography.caption, color: t.textSecondary },
    radio: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 2,
      borderColor: t.textSecondary,
      alignItems: "center",
      justifyContent: "center",
    },
    radioOn: { borderColor: t.accent },
    radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: t.accent },
    swatch: {
      width: 36,
      height: 36,
      borderRadius: 8,
      overflow: "hidden",
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.divider,
    },
    swatchTop: { height: 12 },
    swatchBar: { height: 6, marginTop: 6, marginHorizontal: 5, borderRadius: 2 },
    note: { ...typography.caption, color: t.textSecondary, padding: spacing.lg },
  });
