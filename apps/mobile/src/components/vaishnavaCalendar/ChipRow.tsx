import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, type LayoutChangeEvent } from "react-native";
import Svg, { Line, Rect } from "react-native-svg";
import { radii, spacing, typography } from "@space-kharagpur/ui";
import { useThemedStyles, useTheme } from "../../theme/ThemeProvider";
import type { AppTheme } from "../../theme/themes";

/** Side padding of both chip rows; a scrolled-to chip keeps this much air. */
const EDGE = spacing.lg;

export type Chip<K extends string | number> = { key: K; label: string };

/**
 * A horizontally scrolling row of pill chips.
 *
 * `variant="year"`: tinted fill, accent border and accent text when selected,
 * with a small calendar glyph. `variant="month"`: solid accent fill.
 *
 * Whenever the selection changes — and on first layout — the selected chip
 * is scrolled fully into view (centred where the row allows), so no chip is
 * ever left cut off at the screen edge.
 */
export function ChipRow<K extends string | number>({
  chips,
  selected,
  onSelect,
  variant,
}: {
  chips: readonly Chip<K>[];
  selected: K;
  onSelect: (key: K) => void;
  variant: "year" | "month";
}) {
  const styles = useThemedStyles(makeStyles);
  const theme = useTheme();
  const scrollRef = useRef<ScrollView>(null);
  const layouts = useRef(new Map<K, { x: number; width: number }>());
  const viewport = useRef(0);
  const content = useRef(0);
  // Bumped as layout measurements arrive, so the scroll effect re-runs once
  // the selected chip has actually been measured.
  const [measured, setMeasured] = useState(0);
  const hasScrolled = useRef(false);

  const scrollToSelected = useCallback(() => {
    const chip = layouts.current.get(selected);
    if (!chip || viewport.current === 0) return false;
    const maxX = Math.max(0, content.current - viewport.current);
    const centred = chip.x + chip.width / 2 - viewport.current / 2;
    const x = Math.min(maxX, Math.max(0, centred));
    // Animate on taps; jump on first open so the screen doesn't slide in.
    scrollRef.current?.scrollTo({ x, animated: hasScrolled.current });
    hasScrolled.current = true;
    return true;
  }, [selected]);

  useEffect(() => {
    scrollToSelected();
  }, [scrollToSelected, measured]);

  const onChipLayout = (key: K) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    layouts.current.set(key, { x, width });
    if (key === selected) setMeasured((n) => n + 1);
  };

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      onLayout={(e) => {
        viewport.current = e.nativeEvent.layout.width;
        setMeasured((n) => n + 1);
      }}
      onContentSizeChange={(w) => {
        content.current = w;
        setMeasured((n) => n + 1);
      }}
    >
      {chips.map((chip) => {
        const active = chip.key === selected;
        let icon: ReactNode = null;
        if (variant === "year") {
          icon = <CalendarGlyph color={active ? theme.accent : theme.textSecondary} />;
        }
        return (
          <Pressable
            key={String(chip.key)}
            onLayout={onChipLayout(chip.key)}
            onPress={() => onSelect(chip.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [
              styles.chip,
              variant === "year" && active && styles.yearActive,
              variant === "month" && active && styles.monthActive,
              pressed && styles.pressed,
            ]}
          >
            {icon}
            <Text
              style={[
                styles.label,
                variant === "year" && active && styles.yearActiveLabel,
                variant === "month" && active && styles.monthActiveLabel,
              ]}
            >
              {chip.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function CalendarGlyph({ color }: { color: string }) {
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round">
      <Rect x={3} y={5} width={18} height={16} rx={2} />
      <Line x1={3} y1={10} x2={21} y2={10} />
      <Line x1={8} y1={3} x2={8} y2={7} />
      <Line x1={16} y1={3} x2={16} y2={7} />
    </Svg>
  );
}

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    row: {
      paddingHorizontal: EDGE,
      paddingVertical: spacing.xs,
      gap: spacing.sm,
      alignItems: "center",
    },
    chip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 7,
      borderRadius: radii.full,
      borderWidth: 1,
      borderColor: t.divider,
      backgroundColor: t.surface,
    },
    pressed: {
      opacity: 0.75,
    },
    label: {
      ...typography.bodyMedium,
      fontSize: 14,
      lineHeight: 20,
      color: t.text,
    },
    yearActive: {
      backgroundColor: t.accentSoft,
      borderColor: t.accent,
    },
    yearActiveLabel: {
      color: t.accent,
    },
    monthActive: {
      backgroundColor: t.accent,
      borderColor: t.accent,
    },
    // buttonText is white on the light themes and dark on the dark ones,
    // whose accent is bright — white there would be unreadable.
    monthActiveLabel: {
      color: t.buttonText,
    },
  });
