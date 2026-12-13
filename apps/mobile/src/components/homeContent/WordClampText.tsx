import { useState } from "react";
import { StyleSheet, Text, View, type NativeSyntheticEvent, type StyleProp, type TextLayoutEventData, type TextStyle } from "react-native";

/**
 * Text clamped to `lines` lines that ends with "…" at a word boundary.
 *
 * React Native's own numberOfLines cuts mid-word ("the love of th…"). This
 * lays the full text out invisibly, reads back where each line breaks, and
 * if it runs past `lines`, keeps whole words only — dropping the last one if
 * needed to make room for the ellipsis.
 */
export function WordClampText({
  children,
  lines = 2,
  style,
}: {
  children: string;
  lines?: number;
  style?: StyleProp<TextStyle>;
}) {
  const [clamped, setClamped] = useState<{ source: string; text: string } | null>(null);

  const onLayout = (e: NativeSyntheticEvent<TextLayoutEventData>) => {
    const laid = e.nativeEvent.lines;
    if (laid.length <= lines) {
      setClamped({ source: children, text: children });
      return;
    }
    const kept = laid
      .slice(0, lines)
      .map((l) => l.text)
      .join("")
      .trimEnd();
    // Lines wrap at spaces, so `kept` ends on a whole word; drop that last
    // word to make room for "…" (unless it is the only one).
    const lastSpace = kept.lastIndexOf(" ");
    const text = `${(lastSpace > 0 ? kept.slice(0, lastSpace) : kept).replace(/[\s,.;:–-]+$/, "")}…`;
    setClamped({ source: children, text });
  };

  const ready = clamped?.source === children;
  return (
    <View>
      {/* Measuring copy: full text, no line limit, invisible. */}
      <Text style={[style, styles.measure]} onTextLayout={onLayout} aria-hidden importantForAccessibility="no-hide-descendants">
        {children}
      </Text>
      <Text style={style} numberOfLines={lines} accessibilityLabel={children}>
        {ready ? clamped.text : children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  measure: {
    position: "absolute",
    left: 0,
    right: 0,
    opacity: 0,
  },
});
