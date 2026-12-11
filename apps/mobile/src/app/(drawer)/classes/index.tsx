import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { VideoTab } from "../../../components/classes/VideoTab";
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
 * Opening this screen does *not* pull the channel. The YouTube sync runs
 * only when an admin taps "Sync now" on the Video tab, so this screen costs
 * the same two small queries whether a devotee or an admin opens it.
 */
export default function ClassesScreen() {
  const [activeTab, setActiveTab] = useState<ClassesTab>("video");

  return (
    <View style={styles.container}>
      <View style={styles.tabBar}>
        {TABS.map((tab) => {
          const isActive = tab.key === activeTab;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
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
        <VideoTab />
      </View>
      <View style={[styles.tabPanel, activeTab !== "audio" && styles.tabPanelHidden]}>
        <AudioTab />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.neutral[50],
  },
  tabBar: {
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.neutral[0],
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral[200],
  },
  tab: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    backgroundColor: colors.neutral[0],
    alignItems: "center",
    justifyContent: "center",
  },
  tabActive: {
    backgroundColor: colors.saffron[500],
    borderColor: colors.saffron[500],
  },
  tabPressed: {
    backgroundColor: colors.neutral[100],
  },
  tabLabel: {
    ...typography.bodyMedium,
    color: colors.neutral[600],
  },
  tabLabelActive: {
    color: colors.neutral[0],
  },
  tabPanel: {
    flex: 1,
  },
  tabPanelHidden: {
    display: "none",
  },
});
