import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { fontFamily } from "@space-kharagpur/ui";

/** How long the welcome message stays up before it fades away. */
const VISIBLE_MS = 2500;
const FADE_OUT_MS = 500;

/**
 * Full-screen "Welcome to SPACE Kharagpur" shown once per cold start, right
 * after the native splash. It sits on top of the navigator, not in front of
 * it, so the home screen loads underneath and is ready the moment this
 * fades out. Its background matches the native splash (app.json
 * expo-splash-screen backgroundColor), so the handover doesn't flash.
 */
export function WelcomeOverlay() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, []);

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
      <Animated.View entering={FadeIn.duration(600)} style={styles.content}>
        <Image
          source={require("../../assets/images/icon.png")}
          style={styles.logo}
          contentFit="cover"
        />
        <Text style={styles.welcome}>WELCOME TO</Text>
        <Text style={styles.title}>SPACE Kharagpur</Text>
        <View style={styles.rule} />
      </Animated.View>
    </Animated.View>
  );
}

const SPLASH_BACKGROUND = "#FF8F1F";

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 1000,
    elevation: 1000,
    backgroundColor: SPLASH_BACKGROUND,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    alignItems: "center",
    paddingHorizontal: 24,
  },
  logo: {
    width: 132,
    height: 132,
    borderRadius: 30,
    marginBottom: 32,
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
    marginTop: 6,
    textAlign: "center",
  },
  rule: {
    width: 64,
    height: 2,
    borderRadius: 1,
    backgroundColor: "#FFE0B2",
    marginTop: 16,
  },
});
