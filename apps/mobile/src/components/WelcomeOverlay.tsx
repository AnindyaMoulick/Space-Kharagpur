import { useEffect, useState } from "react";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { fontFamily } from "@space-kharagpur/ui";

/** Must match app.json → expo-splash-screen → imageWidth. */
const NATIVE_SPLASH_ICON_DP = 190;
/** Must match app.json → expo-splash-screen → backgroundColor. */
const SPLASH_BACKGROUND = "#FF8F1F";

const GROW_MS = 700;
/** The welcome message appears this long after the screen opens. */
const MESSAGE_DELAY_MS = 1500;
/** How long the message stays before everything fades to the app. */
const MESSAGE_VISIBLE_MS = 2000;
const FADE_OUT_MS = 500;

/**
 * Launch screen, shown once per cold start right after the native splash.
 *
 * The native splash shows the temple icon as a 190dp circle (Android 12+
 * can't show a bigger one). This screen starts from exactly that circle and
 * grows it into the full rounded-square icon at 80% of the screen width,
 * then "WELCOME TO SPACE Kharagpur" fades in after 1.5 s, and the whole
 * screen fades away to reveal the app, which has been loading underneath.
 */
export function WelcomeOverlay() {
  const [visible, setVisible] = useState(true);
  const { width, height } = useWindowDimensions();
  const size = Math.min(width * 0.8, height * 0.5);
  const grow = useSharedValue(0);

  useEffect(() => {
    grow.value = withTiming(1, { duration: GROW_MS, easing: Easing.out(Easing.cubic) });
    const timer = setTimeout(() => setVisible(false), MESSAGE_DELAY_MS + MESSAGE_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [grow]);

  const iconStyle = useAnimatedStyle(() => {
    const side = interpolate(grow.value, [0, 1], [NATIVE_SPLASH_ICON_DP, size]);
    return {
      width: side,
      height: side,
      borderRadius: interpolate(grow.value, [0, 1], [NATIVE_SPLASH_ICON_DP / 2, size * 0.2]),
    };
  });

  if (!visible) {
    return null;
  }

  return (
    <Animated.View
      exiting={FadeOut.duration(FADE_OUT_MS)}
      style={styles.overlay}
      accessibilityRole="header"
      accessibilityLabel="Welcome to SPACE Kharagpur"
    >
      <Animated.View style={[styles.icon, iconStyle]}>
        <Image
          source={require("../../assets/images/icon.png")}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
        />
      </Animated.View>
      {/* Absolutely positioned under the icon, so the icon stays dead centre. */}
      <Animated.View
        entering={FadeIn.delay(MESSAGE_DELAY_MS).duration(600)}
        style={[styles.message, { top: height / 2 + size / 2 + 28 }]}
      >
        <Text style={styles.welcome}>WELCOME TO</Text>
        <Text style={styles.title}>SPACE Kharagpur</Text>
        <View style={styles.rule} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 1000,
    elevation: 1000,
    backgroundColor: SPLASH_BACKGROUND,
    alignItems: "center",
    justifyContent: "center",
  },
  icon: {
    overflow: "hidden",
  },
  message: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    paddingHorizontal: 24,
  },
  welcome: {
    fontFamily: fontFamily.semiBold,
    fontSize: 16,
    letterSpacing: 4,
    color: "#FFF4E6",
  },
  title: {
    fontFamily: fontFamily.display,
    fontSize: 40,
    color: "#FFFFFF",
    marginTop: 4,
    textAlign: "center",
  },
  rule: {
    width: 64,
    height: 2,
    borderRadius: 1,
    backgroundColor: "#FFE0B2",
    marginTop: 14,
  },
});
