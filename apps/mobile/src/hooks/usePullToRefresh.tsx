import { useCallback, useState } from "react";
import { RefreshControl } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { useTheme } from "../theme/ThemeProvider";

/**
 * Pull-to-refresh for any list screen: refetches every query on screen.
 * Live updates (useLiveUpdates) normally keep screens current already; this
 * is the manual backup.
 *
 *   const refreshControl = usePullToRefresh();
 *   <ScrollView refreshControl={refreshControl}>…
 */
export function usePullToRefresh() {
  const queryClient = useQueryClient();
  const theme = useTheme();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await queryClient.refetchQueries({ type: "active" });
    } finally {
      setRefreshing(false);
    }
  }, [queryClient]);

  return (
    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[theme.accent]} tintColor={theme.accent} />
  );
}
