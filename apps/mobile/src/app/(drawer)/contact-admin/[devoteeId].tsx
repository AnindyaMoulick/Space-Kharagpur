import { View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { formatDevoteeDisplayName, useDevotee } from "@space-kharagpur/api";
import { colors } from "@space-kharagpur/ui";
import { AdminMessageThread } from "../../../components/AdminMessageThread";

export default function AdminThreadScreen() {
  const { devoteeId } = useLocalSearchParams<{ devoteeId: string }>();
  const { data: devotee } = useDevotee(devoteeId);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: devotee ? formatDevoteeDisplayName(devotee) : "" }} />
      <AdminMessageThread devoteeId={devoteeId} />
    </View>
  );
}
