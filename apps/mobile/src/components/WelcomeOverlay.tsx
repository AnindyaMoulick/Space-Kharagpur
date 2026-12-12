import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { Image } from "expo-image";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { fontFamily } from "@space-kharagpur/ui";

/**
 * Must match app.json → expo-splash-screen → backgroundColor: the average
 * colour of icon.png, so the native splash (a plain colour, see below)
 * blends into stage 1 instead of flashing a different orange.
 */
const SPLASH_BACKGROUND = "#CE7B42";
/** Stage 2's plain background, the app's saffron. */
const WELCOME_BACKGROUND = "#FF8F1F";

/** Stage 1: the full-screen logo, from launch to 1.5 s. */
const LOGO_MS = 1500;
/** Stage 2: the welcome text alone, 1.5 s to 4.0 s. */
const WELCOME_MS = 2500;
const CROSSFADE_MS = 300;
const FADE_OUT_MS = 400;

/**
 * Launch sequence, shown once per cold start right after the native splash:
 *
 *   1. 0–1.5 s   the temple artwork full-bleed, edge to edge, status bar
 *                hidden, no text
 *   2. 1.5–4.0 s "WELCOME TO SPACE Kharagpur" alone on plain saffron
 *   3. 4.0 s     fades away to the home page, which has been loading
 *                underneath the whole time
 *
 * The native splash can't show a full-screen picture on Android 12+ (only a
 * small centred icon), so it is configured with a transparent icon on the
 * artwork's average colour: the person sees that colour for a moment, then
 * the artwork, with no small circle in between.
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
      style={[styles.overlay, { backgroundColor: stage === "logo" ? SPLASH_BACKGROUND : WELCOME_BACKGROUND }]}
      accessibilityRole="header"
      accessibilityLabel="Welcome to SPACE Kharagpur"
    >
      {/* Mounted last, so it wins over the app's own status bar while shown. */}
      <StatusBar hidden={stage === "logo"} style="light" />

      {stage === "logo" ? (
        <Animated.View exiting={FadeOut.duration(CROSSFADE_MS)} style={StyleSheet.absoluteFill}>
          <Image
            source={require("../../assets/images/icon.png")}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            contentPosition="center"
            transition={0}
          />
        </Animated.View>
      ) : (
        <Animated.View entering={FadeIn.delay(CROSSFADE_MS).duration(500)} style={styles.message}>
          <Text style={styles.welcome}>WELCOME TO</Text>
          <Text style={styles.title}>SPACE Kharagpur</Text>
          <View style={styles.rule} />
        </Animated.View>
      )}
    </Animated.View>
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
  message: {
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
