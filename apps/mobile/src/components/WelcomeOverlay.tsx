import { useEffect, useState } from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { StatusBar } from "expo-status-bar";
import { Image } from "expo-image";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeInUp,
  FadeOut,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { fontFamily } from "@space-kharagpur/ui";

/**
 * Must match app.json → expo-splash-screen → backgroundColor: the average
 * colour of icon.png, so the native splash (a plain colour, see below)
 * blends into stage 1 instead of flashing a different orange.
 */
const SPLASH_BACKGROUND = "#CE7B42";

const GOLD = "#F3C969";
const GOLD_SOFT = "#FFE6A8";
const MAROON = "#4A0F0B";

/** Stage 1: the framed logo, from launch to 1.5 s. */
const LOGO_MS = 1500;
/** Stage 2: the welcome text alone, 1.5 s to 4.0 s. */
const WELCOME_MS = 2500;
const CROSSFADE_MS = 300;
const FADE_OUT_MS = 400;

/**
 * Launch sequence, shown once per cold start right after the native splash:
 *
 *   1. 0–1.5 s   the whole temple artwork, framed in a gold double border
 *                with corner jewels, on a warm glow; status bar hidden
 *   2. 1.5–4.0 s "WELCOME TO SPACE Kharagpur" alone, gold on deep maroon,
 *                over a slowly turning mandala
 *   3. 4.0 s     fades away to the home page, which has been loading
 *                underneath the whole time
 *
 * The native splash can't show a full-screen picture on Android 12+ (only a
 * small centred icon), so it is configured with a transparent icon on the
 * artwork's average colour: the person sees that colour for a moment, then
 * stage 1, with no small circle in between.
 */
export function WelcomeOverlay() {
  const [stage, setStage] = useState<"logo" | "welcome" | "done">("logo");

  useEffect(() => {
    const toWelcome = setTimeout(() => setStage("welcome"), LOGO_MS);
    const toHome = setTimeout(() => setStage("done"), LOGO_MS + WELCOME_MS);
    return () => {
      clearTimeout(toWelcome);
      clearTimeout(toHome);
    };
  }, []);

  if (stage === "done") {
    return null;
  }

  return (
    <Animated.View
      exiting={FadeOut.duration(FADE_OUT_MS)}
      style={[styles.overlay, { backgroundColor: stage === "logo" ? SPLASH_BACKGROUND : MAROON }]}
      accessibilityRole="header"
      accessibilityLabel="Welcome to SPACE Kharagpur"
    >
      {/* Mounted last, so it wins over the app's own status bar while shown. */}
      <StatusBar hidden style="light" />
      {stage === "logo" ? <LogoStage /> : <WelcomeStage />}
    </Animated.View>
  );
}

// ---- Stage 1 ----------------------------------------------------------------

function LogoStage() {
  const { width, height } = useWindowDimensions();
  // The whole square artwork fits with room around it on any phone.
  const frame = Math.min(width * 0.78, height * 0.48);

  return (
    <Animated.View exiting={FadeOut.duration(CROSSFADE_MS)} style={[StyleSheet.absoluteFill, styles.center]}>
      <Glow from="#EE9A45" to="#8E2E1C" />
      <Animated.View entering={ZoomIn.duration(500).easing(Easing.out(Easing.cubic))}>
        <View style={[styles.outerFrame, { width: frame, height: frame }]}>
          <View style={styles.innerFrame}>
            <Image
              source={require("../../assets/images/icon.png")}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
              transition={0}
            />
          </View>
        </View>
        {/* Corner jewels sit on the outer border. */}
        <Jewel style={{ top: -9, left: -9 }} />
        <Jewel style={{ top: -9, right: -9 }} />
        <Jewel style={{ bottom: -9, left: -9 }} />
        <Jewel style={{ bottom: -9, right: -9 }} />
      </Animated.View>
    </Animated.View>
  );
}

function Jewel({ style }: { style: object }) {
  return (
    <View style={[styles.jewel, style]}>
      <View style={styles.jewelCore} />
    </View>
  );
}

// ---- Stage 2 ----------------------------------------------------------------

function WelcomeStage() {
  const { width, height } = useWindowDimensions();
  const mandala = Math.min(width, height) * 0.95;
  const spin = useSharedValue(0);

  useEffect(() => {
    spin.value = withRepeat(withTiming(360, { duration: 24000, easing: Easing.linear }), -1);
  }, [spin]);

  const spinStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));

  return (
    <Animated.View
      entering={FadeIn.delay(CROSSFADE_MS).duration(400)}
      style={[StyleSheet.absoluteFill, styles.center]}
    >
      <Glow from="#8A2416" to={MAROON} />

      <Animated.View style={[styles.mandala, { width: mandala, height: mandala }, spinStyle]} pointerEvents="none">
        <Mandala size={mandala} />
      </Animated.View>

      <View style={styles.message}>
        <Animated.View entering={FadeIn.delay(CROSSFADE_MS + 100).duration(500)}>
          <Flourish width={180} />
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(CROSSFADE_MS + 250).duration(600)} style={styles.welcomeRow}>
          <View style={styles.welcomeLine} />
          <Text style={styles.welcome}>WELCOME TO</Text>
          <View style={styles.welcomeLine} />
        </Animated.View>

        <Animated.Text
          entering={ZoomIn.delay(CROSSFADE_MS + 450).duration(700).easing(Easing.out(Easing.back(1.4)))}
          style={styles.space}
        >
          SPACE
        </Animated.Text>

        <Animated.Text entering={FadeInUp.delay(CROSSFADE_MS + 700).duration(600)} style={styles.kharagpur}>
          Kharagpur
        </Animated.Text>

        <Animated.View entering={FadeIn.delay(CROSSFADE_MS + 950).duration(600)} style={{ marginTop: 18 }}>
          <Flourish width={220} flip />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

/** A soft radial glow filling the screen. */
function Glow({ from, to }: { from: string; to: string }) {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none">
      <Defs>
        <RadialGradient id="glow" cx="50%" cy="45%" r="75%">
          <Stop offset="0" stopColor={from} />
          <Stop offset="1" stopColor={to} />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#glow)" />
    </Svg>
  );
}

/** Concentric gold rings with petals, drawn faintly behind the text. */
function Mandala({ size }: { size: number }) {
  const c = 100;
  const petals = Array.from({ length: 16 }, (_, i) => (i * 360) / 16);
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200" opacity={0.22}>
      <Circle cx={c} cy={c} r={96} stroke={GOLD} strokeWidth={0.6} fill="none" />
      <Circle cx={c} cy={c} r={88} stroke={GOLD} strokeWidth={0.4} strokeDasharray="2 3" fill="none" />
      <Circle cx={c} cy={c} r={58} stroke={GOLD} strokeWidth={0.5} fill="none" />
      <Circle cx={c} cy={c} r={30} stroke={GOLD} strokeWidth={0.4} strokeDasharray="1 2" fill="none" />
      {petals.map((angle) => (
        <Path
          key={angle}
          d="M100 42 C 108 54, 108 66, 100 74 C 92 66, 92 54, 100 42 Z"
          stroke={GOLD}
          strokeWidth={0.6}
          fill="none"
          transform={`rotate(${angle} 100 100)`}
        />
      ))}
      {petals.map((angle) => (
        <Circle key={`d${angle}`} cx={100} cy={8} r={1.4} fill={GOLD} transform={`rotate(${angle + 11.25} 100 100)`} />
      ))}
    </Svg>
  );
}

/** A gold line flourish with a centre diamond, used above and below the title. */
function Flourish({ width, flip }: { width: number; flip?: boolean }) {
  return (
    <Svg width={width} height={18} viewBox="0 0 220 18" style={flip ? { transform: [{ scaleY: -1 }] } : undefined}>
      <Path d="M4 9 H86" stroke={GOLD} strokeWidth={1} strokeLinecap="round" />
      <Path d="M134 9 H216" stroke={GOLD} strokeWidth={1} strokeLinecap="round" />
      <Path d="M86 9 C 94 2, 100 2, 104 9 C 100 16, 94 16, 86 9 Z" stroke={GOLD} strokeWidth={1} fill="none" />
      <Path d="M134 9 C 126 2, 120 2, 116 9 C 120 16, 126 16, 134 9 Z" stroke={GOLD} strokeWidth={1} fill="none" />
      <Path d="M110 2 L117 9 L110 16 L103 9 Z" fill={GOLD} />
      <Circle cx={4} cy={9} r={2} fill={GOLD} />
      <Circle cx={216} cy={9} r={2} fill={GOLD} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 1000,
    elevation: 1000,
    alignItems: "center",
    justifyContent: "center",
  },
  center: { alignItems: "center", justifyContent: "center" },

  // Stage 1
  outerFrame: {
    padding: 10,
    borderRadius: 30,
    borderWidth: 2.5,
    borderColor: GOLD,
    backgroundColor: "rgba(74, 15, 11, 0.35)",
    shadowColor: "#FFD27A",
    shadowOpacity: 0.55,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 0 },
    elevation: 16,
  },
  innerFrame: {
    flex: 1,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: GOLD_SOFT,
    overflow: "hidden",
  },
  jewel: {
    position: "absolute",
    width: 18,
    height: 18,
    transform: [{ rotate: "45deg" }],
    backgroundColor: GOLD,
    borderWidth: 1.5,
    borderColor: GOLD_SOFT,
    alignItems: "center",
    justifyContent: "center",
  },
  jewelCore: { width: 6, height: 6, backgroundColor: "#B5341F" },

  // Stage 2
  mandala: { position: "absolute" },
  message: { alignItems: "center", paddingHorizontal: 24 },
  welcomeRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 18 },
  welcomeLine: { width: 28, height: 1, backgroundColor: GOLD_SOFT, opacity: 0.8 },
  welcome: {
    fontFamily: fontFamily.semiBold,
    fontSize: 13,
    letterSpacing: 6,
    color: GOLD_SOFT,
  },
  space: {
    fontFamily: fontFamily.display,
    fontSize: 68,
    lineHeight: 76,
    letterSpacing: 10,
    color: GOLD,
    marginTop: 6,
    textAlign: "center",
    textShadowColor: "rgba(255, 196, 92, 0.55)",
    textShadowRadius: 18,
    textShadowOffset: { width: 0, height: 0 },
  },
  kharagpur: {
    fontFamily: fontFamily.displayRegular,
    fontSize: 34,
    letterSpacing: 2,
    color: "#FFFFFF",
    marginTop: -4,
    textAlign: "center",
  },
});
