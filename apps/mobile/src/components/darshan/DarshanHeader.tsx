import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMyDarshanLikes, useProfile } from "@space-kharagpur/api";
import { colors, spacing, typography } from "@space-kharagpur/ui";
import { BackArrowIcon, HeartIcon, ProfileIcon } from "./DarshanIcons";

/**
 * Clean Deity Darshan top bar: Back button, title ("Deity Darshan"),
 * Favorites (heart) button, and Profile button, on the soft cream/peach
 * canvas with dark status-bar indicators.
 */
export function DarshanHeader({
  title = "Deity Darshan",
  showFavorites = true,
  showProfile = true,
  onBack,
}: {
  title?: string;
  showFavorites?: boolean;
  showProfile?: boolean;
  onBack?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { devotee } = useProfile();
  const { data: likes } = useMyDarshanLikes();
  const likeCount = likes?.length ?? 0;

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  return (
    <>
      <StatusBar style="dark" />
      <View style={[styles.container, { paddingTop: insets.top + spacing.xs }]}>
        <Pressable
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={8}
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <BackArrowIcon color={colors.textPrimary} size={23} />
        </Pressable>

        <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>

        <View style={styles.rightActions}>
          {showFavorites ? (
            <Pressable
              onPress={() => router.push("/darshan/favorites")}
              accessibilityRole="button"
              accessibilityLabel={`Favorites${likeCount > 0 ? `, ${likeCount} saved` : ""}`}
              hitSlop={6}
              style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
            >
              <HeartIcon color={likeCount > 0 ? colors.accent : colors.textPrimary} filled={likeCount > 0} size={21} />
            </Pressable>
          ) : null}

          {showProfile ? (
            <Pressable
              onPress={() => router.push("/profile")}
              accessibilityRole="button"
              accessibilityLabel="Open profile"
              hitSlop={6}
              style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
            >
              {devotee?.avatar_url ? (
                <Image source={{ uri: devotee.avatar_url }} style={styles.avatar} />
              ) : (
                <View style={styles.profileCircle}>
                  <ProfileIcon color={colors.textPrimary} size={19} />
                </View>
              )}
            </Pressable>
          ) : null}
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: colors.background,
    gap: spacing.xs,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: {
    opacity: 0.65,
  },
  title: {
    ...typography.h3,
    fontSize: 22,
    lineHeight: 28,
    color: colors.textPrimary,
    flex: 1,
    textAlign: "center",
  },
  rightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  avatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: colors.neutral[200],
    backgroundColor: colors.surfaceMuted,
  },
  profileCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.neutral[300],
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
});
