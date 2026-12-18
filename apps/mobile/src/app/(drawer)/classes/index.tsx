import { StyleSheet, View } from "react-native";
import { PlaylistsHome } from "../../../components/classes/youtube/PlaylistsHome";
import { useThemedStyles } from "../../../theme/ThemeProvider";
import type { AppTheme } from "../../../theme/themes";

/**
 * Classes: YouTube playlists from the channel (constants/youtubePlaylists.ts),
 * so new uploads appear automatically without an app update.
 */
export default function ClassesScreen() {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.container}>
      <PlaylistsHome />
    </View>
  );
}

const makeStyles = (t: AppTheme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: t.background,
    },
  });
