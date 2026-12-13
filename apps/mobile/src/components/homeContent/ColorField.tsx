import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { fontFamily, radii, spacing, typography } from "@space-kharagpur/ui";
import { useTheme, useThemedStyles } from "../../theme/ThemeProvider";
import type { AppTheme } from "../../theme/themes";
import { normalizeHex, readableTextOn, shadeForWhiteText } from "../../utils/color";
import { useHomeColors } from "../../constants/homeTheme";

/** Ready-made card colours; any other colour can be typed as a hex code. */
const SWATCHES = [
  "#E67E22", // saffron
  "#C0392B", // deep red
  "#D81B60", // pink
  "#8E44AD", // purple
  "#283593", // indigo
  "#1E88E5", // blue
  "#00897B", // teal
  "#2E7D32", // green
  "#F9A825", // gold
  "#6D4C41", // brown
  "#37474F", // slate
  "#FFF3E0", // cream
];

/**
 * Card colour for a text-only announcement. `null` means "theme colour"
 * (follows whichever theme each devotee uses).
 */
export function ColorField({
  value,
  onChange,
  title,
  text,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  /** Shown in the live preview. */
  title: string;
  text: string;
}) {
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  // The home carousel draws theme-coloured cards with the home palette.
  const home = useHomeColors();
  const [custom, setCustom] = useState(value && !SWATCHES.includes(value) ? value : "");
  const customValid = custom === "" || normalizeHex(custom) !== null;

  // Same as the home card: white title, colour darkened if it is too light.
  const previewBg = shadeForWhiteText(value ?? home.accent);
  const previewText = "#FFFFFF";

  const onCustom = (input: string) => {
    setCustom(input);
    const hex = normalizeHex(input);
    if (hex) onChange(hex);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.grid}>
        <Swatch
          color={home.accent}
          selected={value === null}
          label="Theme colour"
          onPress={() => {
            setCustom("");
            onChange(null);
          }}
          badge="Theme"
        />
        {SWATCHES.map((color) => (
          <Swatch
            key={color}
            color={color}
            selected={value === color}
            label={`Colour ${color}`}
            onPress={() => {
              setCustom("");
              onChange(color);
            }}
          />
        ))}
      </View>

      <View style={styles.customRow}>
        <Text style={styles.customLabel}>Any colour:</Text>
        <TextInput
          value={custom}
          onChangeText={onCustom}
          placeholder="#RRGGBB"
          placeholderTextColor={theme.textSecondary}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={7}
          style={[styles.customInput, !customValid && { borderColor: theme.danger }]}
          accessibilityLabel="Custom colour hex code"
        />
        <View style={[styles.customChip, { backgroundColor: normalizeHex(custom) ?? "transparent" }]} />
      </View>
      {!customValid ? <Text style={[styles.hint, { color: theme.danger }]}>Use a hex code like #8E44AD.</Text> : null}

      <View style={[styles.preview, { backgroundColor: previewBg }]} accessibilityLabel="Card preview">
        <Text
          style={[styles.previewTitle, { color: previewText }]}
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {title.trim() || text.trim() || "Your title"}
        </Text>
      </View>
    </View>
  );
}

function Swatch({
  color,
  selected,
  label,
  onPress,
  badge,
}: {
  color: string;
  selected: boolean;
  label: string;
  onPress: () => void;
  badge?: string;
}) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={[styles.swatchHit, selected && styles.swatchSelected]}
    >
      <View style={[styles.swatch, { backgroundColor: color }]}>
        {badge ? <Text style={[styles.badge, { color: readableTextOn(color) }]}>{badge}</Text> : null}
        {selected && !badge ? <Text style={[styles.tick, { color: readableTextOn(color) }]}>✓</Text> : null}
      </View>
    </Pressable>
  );
}

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    wrap: {
      gap: spacing.sm,
    },
    grid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.xs,
    },
    // 44 px tap target around a 36 px swatch.
    swatchHit: {
      width: 44,
      height: 44,
      borderRadius: radii.full,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 2,
      borderColor: "transparent",
    },
    swatchSelected: {
      borderColor: t.text,
    },
    swatch: {
      width: 36,
      height: 36,
      borderRadius: radii.full,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.divider,
    },
    badge: {
      fontSize: 9,
      fontWeight: "700",
    },
    tick: {
      fontSize: 16,
      fontWeight: "700",
    },
    customRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
    },
    customLabel: {
      ...typography.body,
      color: t.text,
    },
    customInput: {
      ...typography.body,
      flex: 1,
      minHeight: 44,
      paddingHorizontal: spacing.md,
      borderRadius: radii.md,
      borderWidth: 1,
      borderColor: t.divider,
      backgroundColor: t.surface,
      color: t.text,
    },
    customChip: {
      width: 32,
      height: 32,
      borderRadius: radii.sm,
      borderWidth: 1,
      borderColor: t.divider,
    },
    hint: {
      ...typography.caption,
    },
    preview: {
      borderRadius: radii.lg,
      padding: spacing.lg,
      aspectRatio: 16 / 9,
      alignItems: "center",
      justifyContent: "center",
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
    previewTitle: {
      fontFamily: fontFamily.bold,
      fontSize: 24,
      lineHeight: 30,
      textAlign: "center",
    },
    previewBody: {
      ...typography.body,
      textAlign: "center",
    },
  });
