import { StyleSheet, View } from "react-native";
import Svg, { Circle, G, Line, Path, Rect } from "react-native-svg";
import { spacing } from "@space-kharagpur/ui";
import { useHomeColors } from "../../constants/homeTheme";

/**
 * Delicate ceremonial lotus flanked by tapered hairline rules.
 * Used between major home sections to give the rhythm of a sacred temple app.
 */
export function LotusDivider({ compact = false }: { compact?: boolean }) {
  const homeColors = useHomeColors();
  return (
    <View style={[styles.dividerRow, compact && styles.dividerCompact]} pointerEvents="none">
      <View style={[styles.dividerLine, { backgroundColor: homeColors.gold }]} />
      <Svg width={28} height={18} viewBox="0 0 28 18" fill="none">
        {/* Center petal */}
        <Path
          d="M14 2C12 6 12 10 14 14C16 10 16 6 14 2Z"
          stroke={homeColors.gold}
          strokeWidth={1.3}
          strokeLinejoin="round"
        />
        {/* Inner side petals */}
        <Path
          d="M14 14C10.5 11.5 9 8 10 5C11.5 7 12.8 10 14 14Z"
          stroke={homeColors.gold}
          strokeWidth={1.2}
          strokeLinejoin="round"
        />
        <Path
          d="M14 14C17.5 11.5 19 8 18 5C16.5 7 15.2 10 14 14Z"
          stroke={homeColors.gold}
          strokeWidth={1.2}
          strokeLinejoin="round"
        />
        {/* Outer petals */}
        <Path
          d="M14 14C9.5 14 6.5 11.8 5.5 9C8.2 9.5 11 11.4 14 14Z"
          stroke={homeColors.gold}
          strokeWidth={1.1}
          strokeLinejoin="round"
        />
        <Path
          d="M14 14C18.5 14 21.5 11.8 22.5 9C19.8 9.5 17 11.4 14 14Z"
          stroke={homeColors.gold}
          strokeWidth={1.1}
          strokeLinejoin="round"
        />
        <Line x1={9} y1={16} x2={19} y2={16} stroke={homeColors.gold} strokeWidth={1.1} strokeLinecap="round" />
      </Svg>
      <View style={[styles.dividerLine, { backgroundColor: homeColors.gold }]} />
    </View>
  );
}

/**
 * Subtle translucent temple shikhara / arch watermark placed inside the hero
 * header so the top bar immediately reads as a sacred sanctuary.
 */
export function TempleHeaderWatermark({ color }: { color: string }) {
  return (
    <View style={styles.headerWatermark} pointerEvents="none">
      <Svg width={220} height={120} viewBox="0 0 220 120" fill="none" opacity={0.11}>
        {/* Concentric lotus mandala arcs */}
        <Circle cx={185} cy={18} r={62} stroke={color} strokeWidth={1.2} strokeDasharray="3 5" />
        <Circle cx={185} cy={18} r={44} stroke={color} strokeWidth={1.2} />
        {/* Stylized temple shikhara dome silhouette */}
        <Path
          d="M126 120V84C126 64 142 46 156 32C170 46 186 64 186 84V120"
          stroke={color}
          strokeWidth={1.5}
        />
        <Path d="M156 16V32" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
        <Circle cx={156} cy={13} r={3} stroke={color} strokeWidth={1.4} />
        <Path d="M138 120V92C138 78 146 68 156 60C166 68 174 78 174 92V120" stroke={color} strokeWidth={1.2} />
        {/* Ornamental scallop arch */}
        <Path
          d="M16 120C32 96 54 88 76 102C92 86 112 88 126 106"
          stroke={color}
          strokeWidth={1.2}
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
}

/** Crisp 18px sacred tilak / diamond accent placed before section titles. */
export function SacredDot({ color }: { color: string }) {
  return (
    <Svg width={12} height={14} viewBox="0 0 12 14" fill="none">
      <Path
        d="M6 1L9.5 6.5L6 13L2.5 6.5L6 1Z"
        stroke={color}
        strokeWidth={1.35}
        fill={color}
        fillOpacity={0.22}
      />
    </Svg>
  );
}

/** Sacred diya (oil lamp) icon for the Darshan status sanctuary card. */
export function DiyaLampIcon({ color, flameColor, size = 24 }: { color: string; flameColor: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {/* Flame */}
      <Path
        d="M12 3C10.4 5.5 9.8 7.5 10.6 9.1C11 9.8 11.5 10.2 12 10.2C12.5 10.2 13 9.8 13.4 9.1C14.2 7.5 13.6 5.5 12 3Z"
        fill={flameColor}
        fillOpacity={0.28}
        stroke={flameColor}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
      {/* Lamp bowl */}
      <Path
        d="M4 13.5C4.8 17.2 8 19.5 12 19.5C16 19.5 19.2 17.2 20 13.5H4Z"
        stroke={color}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Path d="M8.5 21H15.5" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
    </Svg>
  );
}

/** Clean menu glyph for opening the navigation drawer from the Home header. */
export function MenuGlyph({ color }: { color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round">
      <Line x1={4} y1={7} x2={20} y2={7} />
      <Line x1={4} y1={12} x2={16} y2={12} />
      <Line x1={4} y1={17} x2={20} y2={17} />
    </Svg>
  );
}

/**
 * Bespoke monochrome line icons for every Quick Action tile on the Home screen.
 * Replaces inconsistent platform emojis with uniform sacred iconography.
 */
export function TempleActionIcon({ actionKey, color, size = 24 }: { actionKey: string; color: string; size?: number }) {
  const stroke = { stroke: color, strokeWidth: 1.75, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {actionKey === "seva" ? (
        // Folded hands / offering lotus
        <G {...stroke}>
          <Path d="M12 4.5C10.5 7.5 10.5 11 12 14.5C13.5 11 13.5 7.5 12 4.5Z" />
          <Path d="M12 14.5C8.5 12.5 6.8 9.8 7.5 7C9.5 8.5 10.8 11 12 14.5Z" />
          <Path d="M12 14.5C15.5 12.5 17.2 9.8 16.5 7C14.5 8.5 13.2 11 12 14.5Z" />
          <Path d="M5 17.5C7 16.5 9.5 16.5 12 18C14.5 16.5 17 16.5 19 17.5" />
          <Path d="M8 20.5H16" />
        </G>
      ) : actionKey === "daily-seva" ? (
        // Daily schedule clock + calendar
        <G {...stroke}>
          <Rect x={3.5} y={5} width={17} height={15.5} rx={3} />
          <Line x1={8} y1={3} x2={8} y2={6.5} />
          <Line x1={16} y1={3} x2={16} y2={6.5} />
          <Line x1={3.5} y1={9.5} x2={20.5} y2={9.5} />
          <Path d="M12 12.5V15L14 16.2" />
        </G>
      ) : actionKey === "check-in" ? (
        // QR scanner frame
        <G {...stroke}>
          <Path d="M4 8V6C4 4.9 4.9 4 6 4H8" />
          <Path d="M16 4H18C19.1 4 20 4.9 20 6V8" />
          <Path d="M20 16V18C20 19.1 19.1 20 18 20H16" />
          <Path d="M8 20H6C4.9 20 4 19.1 4 18V16" />
          <Line x1={6.5} y1={12} x2={17.5} y2={12} />
          <Rect x={8.5} y={8} width={2.5} height={2.5} />
          <Rect x={13} y={13.5} width={2.5} height={2.5} />
        </G>
      ) : actionKey === "classes" ? (
        // Open scripture book + play badge
        <G {...stroke}>
          <Path d="M3.5 6.5C6.2 5.5 9.3 5.8 12 7.5C14.7 5.8 17.8 5.5 20.5 6.5V18.5C17.8 17.5 14.7 17.8 12 19.5C9.3 17.8 6.2 17.5 3.5 18.5V6.5Z" />
          <Line x1={12} y1={7.5} x2={12} y2={19.5} />
        </G>
      ) : actionKey === "darshan" ? (
        // Sacred diya lamp
        <G {...stroke}>
          <Path d="M12 3.5C10.7 5.6 10.2 7.2 10.9 8.6C11.2 9.2 11.6 9.5 12 9.5C12.4 9.5 12.8 9.2 13.1 8.6C13.8 7.2 13.3 5.6 12 3.5Z" />
          <Path d="M4.5 13C5.3 16.6 8.3 18.8 12 18.8C15.7 18.8 18.7 16.6 19.5 13H4.5Z" />
          <Line x1={8.5} y1={20.8} x2={15.5} y2={20.8} />
        </G>
      ) : actionKey === "notifications" ? (
        // Temple bell
        <G {...stroke}>
          <Path d="M12 3V4.5" />
          <Path d="M6.5 16.5H17.5C16.3 15 16 13.3 16 11C16 7.9 14.2 5.5 12 5.5C9.8 5.5 8 7.9 8 11C8 13.3 7.7 15 6.5 16.5Z" />
          <Path d="M10 16.5C10.3 18 11.1 19 12 19C12.9 19 13.7 18 14 16.5" />
        </G>
      ) : actionKey === "calendar" ? (
        // Vaishnava lunar calendar / moon + star
        <G {...stroke}>
          <Rect x={3.5} y={5} width={17} height={15.5} rx={3} />
          <Line x1={8} y1={3} x2={8} y2={6.5} />
          <Line x1={16} y1={3} x2={16} y2={6.5} />
          <Line x1={3.5} y1={9.5} x2={20.5} y2={9.5} />
          <Path d="M12 12L13 14L15 14.3L13.5 15.7L13.9 17.7L12 16.7L10.1 17.7L10.5 15.7L9 14.3L11 14L12 12Z" />
        </G>
      ) : actionKey === "yatras" ? (
        // Pilgrimage path & temple pin
        <G {...stroke}>
          <Path d="M12 20.5C12 20.5 18 15 18 10C18 6.7 15.3 4 12 4C8.7 4 6 6.7 6 10C6 15 12 20.5 12 20.5Z" />
          <Circle cx={12} cy={10} r={2.5} />
        </G>
      ) : actionKey === "devotees" ? (
        // Sangha / devotees community
        <G {...stroke}>
          <Circle cx={9.5} cy={8.5} r={3} />
          <Path d="M4 19C4.5 15.8 6.8 14 9.5 14C12.2 14 14.5 15.8 15 19" />
          <Circle cx={16.5} cy={9.5} r={2.2} />
          <Path d="M16.5 14.2C18.5 14.4 20 15.8 20.5 18.5" />
        </G>
      ) : actionKey === "contact-admin" ? (
        // Message / envelope
        <G {...stroke}>
          <Rect x={3.5} y={5.5} width={17} height={13} rx={2.5} />
          <Path d="M4.5 7L12 12.8L19.5 7" />
        </G>
      ) : actionKey === "profile" ? (
        // Profile circle
        <G {...stroke}>
          <Circle cx={12} cy={8.5} r={3.5} />
          <Path d="M5 19.5C5.8 16 8.5 14 12 14C15.5 14 18.2 16 19 19.5" />
        </G>
      ) : actionKey === "approvals" ? (
        // Verified checkmark badge
        <G {...stroke}>
          <Circle cx={12} cy={12} r={8.5} />
          <Path d="M8.5 12.3L10.9 14.7L15.8 9.6" />
        </G>
      ) : (
        // Forms / clipboard
        <G {...stroke}>
          <Rect x={5} y={4.5} width={14} height={16} rx={2.5} />
          <Path d="M9 4.5V3.5C9 3 9.4 2.5 10 2.5H14C14.6 2.5 15 3 15 3.5V4.5" />
          <Line x1={8.5} y1={10} x2={15.5} y2={10} />
          <Line x1={8.5} y1={14} x2={15.5} y2={14} />
          <Line x1={8.5} y1={17.5} x2={12.5} y2={17.5} />
        </G>
      )}
    </Svg>
  );
}

const styles = StyleSheet.create({
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.lg,
    gap: spacing.sm,
    opacity: 0.72,
  },
  dividerCompact: {
    marginBottom: spacing.md,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    opacity: 0.65,
  },
  headerWatermark: {
    position: "absolute",
    right: -12,
    bottom: -14,
  },
});
