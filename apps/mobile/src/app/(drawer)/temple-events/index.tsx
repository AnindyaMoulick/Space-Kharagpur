import { useMemo, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { splitHomeEvents, useHomeEvents, useProfile } from "@space-kharagpur/api";
import { spacing, typography } from "@space-kharagpur/ui";
import { useThemedStyles } from "../../../theme/ThemeProvider";
import type { AppTheme } from "../../../theme/themes";
import { TabSwitch } from "../../../components/homeContent/listParts";
import { HomeEventCard } from "../../../components/home/HomeEventsSection";

type Tab = "upcoming" | "past";
const TABS = [
  { key: "upcoming", label: "Upcoming" },
  { key: "past", label: "Past" },
] as const;

/** See All: every home event, Upcoming and Past. Edit/Delete live on the detail screen. */
export default function HomeEventsScreen() {
  const styles = useThemedStyles(makeStyles);
  const { isAdmin } = useProfile();
  const { data, isLoading, error, refetch, isRefetching } = useHomeEvents();
  const [tab, setTab] = useState<Tab>("upcoming");
  const lists = useMemo(() => splitHomeEvents(data ?? []), [data]);
  const items = lists[tab];

  return (
    <View style={styles.screen}>
      <TabSwitch value={tab} tabs={TABS} onChange={setTab} />
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshing={isRefetching}
        onRefresh={refetch}
        renderItem={({ item }) => <HomeEventCard event={item} />}
        ListEmptyComponent={
          isLoading ? null : (
            <Text style={styles.empty}>
              {error
                ? "Couldn't load events. Pull down to try again."
                : tab === "upcoming"
                  ? isAdmin
                    ? "No upcoming events – tap + on the home screen to add one."
                    : "No upcoming events."
                  : "No past events."}
            </Text>
          )
        }
      />
    </View>
  );
}

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: t.background,
    },
    list: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.xxl,
      gap: spacing.md,
    },
    empty: {
      ...typography.body,
      color: t.textSecondary,
      textAlign: "center",
      marginTop: spacing.xxl,
    },
  });
