import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAudioTracks, useCan } from "@space-kharagpur/api";
import { radii, spacing, typography } from "@space-kharagpur/ui";
import { PlaylistsHome } from "../../../components/classes/youtube/PlaylistsHome";
import { useThemedStyles } from "../../../theme/ThemeProvider";
import type { AppTheme } from "../../../theme/themes";
import { AudioTab } from "../../../components/classes/AudioTab";

type ClassesTab = "video" | "audio";

const TABS: Array<{ key: ClassesTab; label: string }> = [
  { key: "video", label: "Videos" },
  { key: "audio", label: "Audio" },
];

/**
 * Classes = two side-by-side tabs across the top, Videos first. Both halves
 * are components on this one screen rather than pushed routes, so switching
 * between them is instant and doesn't stack a back arrow between them.
 *
 * Videos come straight from the channel's YouTube playlists
 * (constants/youtubePlaylists.ts), so new uploads appear without an app
 * update.
 *
 * The Audio tab (and with it the tab bar) only shows once at least one
 * track exists, so users never land on an empty tab. Admins always see it,
 * since that is where they upload the first track.
 */
export default function ClassesScreen() {
  const styles = useThemedStyles(makeStyles);
  const [selectedTab, setSelectedTab] = useState<ClassesTab>("video");
  const canManage = useCan().can("manage_classes");
  const { data: tracks } = useAudioTracks();
  const showAudio = canManage || (tracks?.length ?? 0) > 0;
  const activeTab: ClassesTab = showAudio ? selectedTab : "video";

  if (!showAudio) {
    return (
      <View style={styles.container}>
        <PlaylistsHome />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.tabBar}>
        {TABS.map((tab) => {
          const isActive = tab.key === activeTab;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setSelectedTab(tab.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              style={({ pressed }) => [
                styles.tab,
                isActive && styles.tabActive,
                pressed && !isActive && styles.tabPressed,
              ]}
            >
              <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* Both stay mounted, hidden with display: none rather than
          unmounted, so switching tabs keeps each side's scroll position and
          section filter — and, on Audio, doesn't cut off a playing track. */}
      <View style={[styles.tabPanel, activeTab !== "video" && styles.tabPanelHidden]}>
        <PlaylistsHome />
      </View>
      <View style={[styles.tabPanel, activeTab !== "audio" && styles.tabPanelHidden]}>
        <AudioTab />
      </View>
    </View>
  );
}

const makeStyles = (t: AppTheme) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: t.background,
  },
  tabBar: {
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: t.surface,
    borderBottomWidth: 1,
    borderBottomColor: t.divider,
  },
  tab: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: t.divider,
    backgroundColor: t.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  tabActive: {
    backgroundColor: t.button,
    borderColor: t.button,
  },
  tabPressed: {
    backgroundColor: t.surfaceMuted,
  },
  tabLabel: {
    ...typography.bodyMedium,
    color: t.textSecondary,
  },
  tabLabelActive: {
    color: t.buttonText,
  },
  tabPanel: {
    flex: 1,
  },
  tabPanelHidden: {
    display: "none",
  },
});
