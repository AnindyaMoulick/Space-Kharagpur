import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { getDarshanImageSource, type Darshan } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { useDarshanActions } from "../../hooks/useDarshanActions";
import { ToastBanner } from "../ToastBanner";

/** Browser-only: triggers a real file download via a throwaway <a download>, since web has no gallery to save into. */
function downloadImageWeb(darshan: Darshan) {
  if (typeof document === "undefined") return;
  const link = document.createElement("a");
  // Drive-backed rows resolve to the darshan-image function URL, which
  // carries the session token in its query string — the only way a plain
  // <a download> can authenticate.
  link.href = getDarshanImageSource(darshan).uri;
  link.download = `darshan-${darshan.darshan_date}-${darshan.slot}.jpg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Save / Share / Favorite / Wallpaper row for the full-screen viewer.
 * Save and Share are self-contained (useDarshanActions handles the
 * download-then-act flow and its own toast); Favorite is controlled by the
 * caller since it depends on the signed-in devotee's favorites, which the
 * viewer screen already has loaded. Wallpaper only renders on Android — no
 * real API exists for it on iOS, and web obviously has no wallpaper.
 */
export function DarshanActionBar({
  darshan,
  isFavorited,
  isFavoritePending,
  onToggleFavorite,
}: {
  darshan: Darshan;
  isFavorited: boolean;
  isFavoritePending: boolean;
  onToggleFavorite: () => void;
}) {
  const { toastMessage, saveToGallery, share, setAsWallpaper } = useDarshanActions();

  const handleSave = () => {
    if (Platform.OS === "web") {
      downloadImageWeb(darshan);
      return;
    }
    saveToGallery(darshan);
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.bar}>
        <ActionButton icon="💾" label="Save" onPress={handleSave} />
        <ActionButton icon="↗️" label="Share" onPress={() => share(darshan)} />
        <ActionButton
          icon={isFavorited ? "❤️" : "🤍"}
          label={isFavorited ? "Saved" : "Favorite"}
          onPress={onToggleFavorite}
          disabled={isFavoritePending}
        />
        {Platform.OS === "android" ? (
          <ActionButton icon="🖼️" label="Wallpaper" onPress={() => setAsWallpaper(darshan)} />
        ) : null}
      </View>
      <ToastBanner message={toastMessage} />
    </View>
  );
}

function ActionButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.button, pressed && styles.buttonPressed, disabled && styles.buttonDisabled]}
    >
      <Text style={styles.icon}>{icon}</Text>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "relative",
  },
  bar: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: "rgba(26, 26, 26, 0.85)",
  },
  button: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  buttonPressed: {
    backgroundColor: "rgba(255, 255, 255, 0.1)",
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  icon: {
    fontSize: 22,
  },
  label: {
    ...typography.caption,
    color: colors.neutral[0],
    marginTop: 2,
  },
});
