import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  type DevoteeGender,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { KeyboardAwareScrollView, type KeyboardAwareScrollViewHandle } from "../components/keyboard";

type EmailMode = "sign-in" | "sign-up";

export default function LoginScreen() {
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [emailMode, setEmailMode] = useState<EmailMode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [gender, setGender] = useState<DevoteeGender | null>(null);
  // Shown inline rather than via Alert.alert, which is a no-op on web —
  // there a failed sign-in used to look like nothing happened at all.
  const [message, setMessage] = useState<{ kind: "error" | "info"; text: string } | null>(null);
  const scrollRef = useRef<KeyboardAwareScrollViewHandle>(null);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const revealFocused = () => scrollRef.current?.scrollToFocusedInput();

  const errorText = (error: unknown) =>
    error instanceof Error ? error.message : "Something went wrong. Please try again.";

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setMessage(null);
    try {
      await signInWithGoogle();
    } catch (error) {
      setMessage({ kind: "error", text: `Sign-in failed: ${errorText(error)}` });
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleEmailSubmit = async () => {
    if (!email.trim() || !password) return;
    if (emailMode === "sign-up" && (!name.trim() || !gender)) return;
    setIsSigningIn(true);
    setMessage(null);
    try {
      if (emailMode === "sign-up") {
        await signUpWithEmail(email.trim(), password, name.trim(), gender as DevoteeGender);
        setMessage({
          kind: "info",
          text: "Check your email. If email confirmation is enabled for this project, confirm your address before signing in. Otherwise you're signed in already.",
        });
      } else {
        await signInWithEmail(email.trim(), password);
      }
    } catch (error) {
      setMessage({
        kind: "error",
        text: `${emailMode === "sign-up" ? "Couldn't create account" : "Sign-in failed"}: ${errorText(error)}`,
      });
    } finally {
      setIsSigningIn(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      {/* bottomOffset keeps the Sign in button visible under the focused field. */}
      <KeyboardAwareScrollView ref={scrollRef} bottomOffset={96} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Space Kharagpur</Text>
        <Text style={styles.subtitle}>
          Simple living, high thinking — your gateway to Krishna consciousness at Kharagpur
        </Text>

        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
          onPress={handleGoogleSignIn}
          disabled={isSigningIn}
        >
          <Text style={styles.buttonText}>{isSigningIn ? "Signing in…" : "Sign in with Google"}</Text>
        </Pressable>

        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>or</Text>
          <View style={styles.dividerLine} />
        </View>

        <View style={styles.segmented}>
          <Pressable
            style={[styles.segment, emailMode === "sign-in" && styles.segmentActive]}
            onPress={() => setEmailMode("sign-in")}
          >
            <Text style={[styles.segmentText, emailMode === "sign-in" && styles.segmentTextActive]}>
              Sign in
            </Text>
          </Pressable>
          <Pressable
            style={[styles.segment, emailMode === "sign-up" && styles.segmentActive]}
            onPress={() => setEmailMode("sign-up")}
          >
            <Text style={[styles.segmentText, emailMode === "sign-up" && styles.segmentTextActive]}>
              Create account
            </Text>
          </Pressable>
        </View>

        {emailMode === "sign-up" && (
          <>
            <TextInput
              style={styles.input}
              placeholder="Name"
              placeholderTextColor={colors.neutral[400]}
              value={name}
              onChangeText={setName}
              onFocus={revealFocused}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => emailRef.current?.focus()}
            />
            <View style={styles.segmented}>
              <Pressable
                style={[styles.segment, gender === "male" && styles.segmentActive]}
                onPress={() => setGender("male")}
              >
                <Text style={[styles.segmentText, gender === "male" && styles.segmentTextActive]}>
                  Male
                </Text>
              </Pressable>
              <Pressable
                style={[styles.segment, gender === "female" && styles.segmentActive]}
                onPress={() => setGender("female")}
              >
                <Text style={[styles.segmentText, gender === "female" && styles.segmentTextActive]}>
                  Female
                </Text>
              </Pressable>
            </View>
          </>
        )}

        <TextInput
          ref={emailRef}
          style={styles.input}
          placeholder="Email"
          placeholderTextColor={colors.neutral[400]}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
          onFocus={revealFocused}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <TextInput
          ref={passwordRef}
          style={styles.input}
          placeholder="Password"
          placeholderTextColor={colors.neutral[400]}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoComplete={emailMode === "sign-up" ? "new-password" : "current-password"}
          onFocus={revealFocused}
          returnKeyType="done"
          onSubmitEditing={handleEmailSubmit}
        />

        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.outlineButton,
            pressed && styles.outlineButtonPressed,
            (!email.trim() ||
              !password ||
              (emailMode === "sign-up" && (!name.trim() || !gender))) &&
              styles.buttonDisabled,
          ]}
          onPress={handleEmailSubmit}
          disabled={
            isSigningIn ||
            !email.trim() ||
            !password ||
            (emailMode === "sign-up" && (!name.trim() || !gender))
          }
        >
          <Text style={styles.outlineButtonText}>
            {isSigningIn ? "Please wait…" : emailMode === "sign-up" ? "Create account" : "Sign in"}
          </Text>
        </Pressable>

        {message && (
          <Text
            accessibilityLiveRegion="polite"
            style={[styles.message, message.kind === "error" && styles.messageError]}
          >
            {message.text}
          </Text>
        )}
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.neutral[50],
  },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: spacing.xxl,
    paddingVertical: spacing.xxl,
    gap: spacing.md,
  },
  title: {
    ...typography.display,
    color: colors.saffron[600],
    textAlign: "center",
  },
  subtitle: {
    // Lora (the app's verse face) reads softer than the Inter body text and
    // pairs with the Cormorant title above it.
    ...typography.verse,
    fontSize: 16,
    lineHeight: 26,
    letterSpacing: 0.2,
    color: colors.neutral[600],
    textAlign: "center",
    // Narrow measure so the line breaks into two balanced lines.
    maxWidth: 300,
    alignSelf: "center",
    paddingHorizontal: spacing.sm,
    marginTop: spacing.xs,
    marginBottom: spacing.xl,
  },
  button: {
    backgroundColor: colors.saffron[500],
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: radii.md,
    alignItems: "center",
  },
  buttonPressed: {
    backgroundColor: colors.saffron[600],
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    ...typography.bodyMedium,
    color: colors.neutral[0],
  },
  divider: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginVertical: spacing.sm,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.neutral[200],
  },
  dividerText: {
    ...typography.caption,
    color: colors.neutral[400],
  },
  segmented: {
    flexDirection: "row",
    backgroundColor: colors.neutral[100],
    borderRadius: radii.md,
    padding: 2,
  },
  segment: {
    flex: 1,
    paddingVertical: spacing.sm,
    alignItems: "center",
    borderRadius: radii.sm,
  },
  segmentActive: {
    backgroundColor: colors.neutral[0],
  },
  segmentText: {
    ...typography.label,
    color: colors.neutral[500],
  },
  segmentTextActive: {
    color: colors.text,
  },
  input: {
    ...typography.body,
    color: colors.neutral[800],
    backgroundColor: colors.neutral[0],
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  outlineButton: {
    borderWidth: 1,
    borderColor: colors.saffron[500],
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: radii.md,
    alignItems: "center",
  },
  outlineButtonPressed: {
    backgroundColor: colors.saffron[50],
  },
  outlineButtonText: {
    ...typography.bodyMedium,
    color: colors.saffron[600],
  },
  message: {
    ...typography.body,
    color: colors.neutral[600],
    textAlign: "center",
  },
  messageError: {
    color: colors.semantic.danger,
  },
});
