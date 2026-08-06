import { useState } from "react";
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { formatDevoteeDisplayName, useDevotee, useProfile, useSendAdminMessage, useThread } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";

/** Chat view for one devotee's shared thread with the admin team. Used both
 * for a devotee viewing their own thread and for an admin viewing a
 * specific devotee's thread. */
export function AdminMessageThread({ devoteeId }: { devoteeId: string }) {
  const { devotee: viewer } = useProfile();
  const { data: messages, isLoading } = useThread(devoteeId);
  const { data: threadOwner } = useDevotee(devoteeId);
  const sendMessage = useSendAdminMessage();
  const [text, setText] = useState("");

  const handleSend = () => {
    if (!viewer || !text.trim()) return;
    sendMessage.mutate(
      { devoteeId, senderId: viewer.id, message: text.trim() },
      {
        onSuccess: () => setText(""),
        onError: (error) => {
          Alert.alert("Couldn't send message", error instanceof Error ? error.message : "Please try again.");
        },
      },
    );
  };

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>Loading conversation…</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <FlatList
        style={styles.list}
        contentContainerStyle={styles.listContent}
        data={messages}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={
          <View style={styles.centered}>
            <Text style={typography.body}>
              {threadOwner
                ? `Start the conversation with ${formatDevoteeDisplayName(threadOwner)}.`
                : "No messages yet — say hello."}
            </Text>
          </View>
        }
        renderItem={({ item }) => <MessageBubble senderId={item.sender_id} message={item.message} createdAt={item.created_at} />}
      />
      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          placeholder="Write a message…"
          placeholderTextColor={colors.neutral[400]}
          value={text}
          onChangeText={setText}
          multiline
        />
        <Pressable
          style={({ pressed }) => [styles.sendButton, pressed && styles.sendButtonPressed]}
          onPress={handleSend}
          disabled={sendMessage.isPending || !text.trim()}
        >
          <Text style={styles.sendButtonText}>Send</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function MessageBubble({
  senderId,
  message,
  createdAt,
}: {
  senderId: string;
  message: string;
  createdAt: string;
}) {
  const { devotee: viewer } = useProfile();
  const { data: sender } = useDevotee(senderId);
  const isMine = senderId === viewer?.id;

  return (
    <View style={[styles.bubbleRow, isMine && styles.bubbleRowMine]}>
      <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleTheirs]}>
        <Text style={[styles.bubbleAuthor, isMine && styles.bubbleAuthorMine]}>
          {sender ? formatDevoteeDisplayName(sender) : "…"}
        </Text>
        <Text style={[styles.bubbleText, isMine && styles.bubbleTextMine]}>{message}</Text>
        <Text style={[styles.bubbleMeta, isMine && styles.bubbleMetaMine]}>
          {new Date(createdAt).toLocaleString()}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  list: {
    flex: 1,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  bubbleRow: {
    flexDirection: "row",
  },
  bubbleRowMine: {
    justifyContent: "flex-end",
  },
  bubble: {
    maxWidth: "80%",
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  bubbleTheirs: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  bubbleMine: {
    backgroundColor: colors.saffron[500],
  },
  bubbleAuthor: {
    ...typography.label,
    color: colors.saffron[700],
  },
  bubbleAuthorMine: {
    color: colors.saffron[50],
  },
  bubbleText: {
    ...typography.body,
    color: colors.text,
    marginTop: spacing.xs,
  },
  bubbleTextMine: {
    color: colors.card,
  },
  bubbleMeta: {
    ...typography.caption,
    color: colors.neutral[400],
    marginTop: spacing.xs,
  },
  bubbleMetaMine: {
    color: colors.saffron[100],
  },
  composer: {
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.neutral[200],
    backgroundColor: colors.card,
    alignItems: "flex-end",
  },
  input: {
    flex: 1,
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.background,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    maxHeight: 100,
  },
  sendButton: {
    backgroundColor: colors.saffron[500],
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  sendButtonPressed: {
    backgroundColor: colors.saffron[600],
  },
  sendButtonText: {
    ...typography.bodyMedium,
    color: colors.card,
  },
});
