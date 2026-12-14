import { useCallback, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect } from "expo-router";
import {
  formatDevoteeDisplayName,
  newMessageId,
  useDevotee,
  useProfile,
  useSendAdminMessage,
  useThread,
  useThreadRealtime,
  type AdminMessage,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { useKeyboardOverlap } from "./keyboard";
import { SEND_BUTTON_SIZE, SendButton } from "./SendButton";

type DeliveryStatus = "sending" | "sent" | "failed";
type ChatRow = AdminMessage & { status: DeliveryStatus };
type PendingMessage = ChatRow & { status: "sending" | "failed" };

/**
 * Chat view for one devotee's shared thread with the admin team. Used both
 * for a devotee viewing their own thread and for an admin viewing a
 * specific devotee's thread.
 *
 * - Live: new messages arrive over Supabase Realtime while the screen is
 *   open (useThreadRealtime); nothing needs a refresh.
 * - Instant send: a message shows the moment Send is tapped ("Sending…"),
 *   turns into a tick when the server has it, or offers "Failed – tap to
 *   retry". It carries its final id from the start, so it never shows twice.
 * - Keyboard: the composer sits directly on top of the keyboard and the list
 *   shrinks above it; with the keyboard closed it sits above the phone's
 *   navigation bar (SafeBottomFrame in the root layout).
 */
export function AdminMessageThread({ devoteeId }: { devoteeId: string }) {
  const { devotee: viewer } = useProfile();
  const { data: messages, isLoading } = useThread(devoteeId);
  const { data: threadOwner } = useDevotee(devoteeId);
  const sendMessage = useSendAdminMessage();
  const [text, setText] = useState("");
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [focused, setFocused] = useState(false);
  const listRef = useRef<FlatList<ChatRow>>(null);
  const { frameRef, keyboardPad, measureFrame } = useKeyboardOverlap();

  // Subscribed only while this screen is the one on show.
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  useThreadRealtime(devoteeId, focused);

  const rows = useMemo<ChatRow[]>(() => {
    const server = messages ?? [];
    const serverIds = new Set(server.map((m) => m.id));
    return [
      ...server.map((m) => ({ ...m, status: "sent" as const })),
      ...pending.filter((p) => !serverIds.has(p.id)),
    ];
  }, [messages, pending]);

  const scrollToEnd = useCallback((animated = true) => {
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated }));
  }, []);

  const deliver = (message: PendingMessage) => {
    sendMessage.mutate(
      { id: message.id, devoteeId, senderId: message.sender_id, message: message.message },
      {
        onSuccess: () => setPending((list) => list.filter((p) => p.id !== message.id)),
        onError: () =>
          setPending((list) => list.map((p) => (p.id === message.id ? { ...p, status: "failed" } : p))),
      },
    );
  };

  const handleSend = () => {
    const body = text.trim();
    if (!viewer || !body) return;
    const message: PendingMessage = {
      id: newMessageId(),
      devotee_id: devoteeId,
      sender_id: viewer.id,
      message: body,
      created_at: new Date().toISOString(),
      status: "sending",
    };
    setPending((list) => [...list, message]);
    // Clear at once; the input keeps focus, so the keyboard stays open.
    setText("");
    deliver(message);
    scrollToEnd();
  };

  const retry = (id: string) => {
    const message = pending.find((p) => p.id === id);
    if (!message) return;
    setPending((list) => list.map((p) => (p.id === id ? { ...p, status: "sending" } : p)));
    deliver({ ...message, status: "sending" });
  };

  if (isLoading && !messages) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>Loading conversation…</Text>
      </View>
    );
  }

  const canSend = Boolean(viewer && text.trim());

  return (
    <View ref={frameRef} onLayout={measureFrame} style={[styles.container, { paddingBottom: keyboardPad }]}>
      <FlatList
        ref={listRef}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        data={rows}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "none"}
        // New message, or the list got shorter because the keyboard opened:
        // keep the newest message in view.
        onContentSizeChange={() => scrollToEnd(false)}
        onLayout={() => scrollToEnd(false)}
        ListEmptyComponent={
          <View style={styles.centered}>
            <Text style={typography.body}>
              {threadOwner
                ? `Start the conversation with ${formatDevoteeDisplayName(threadOwner)}.`
                : "No messages yet — say hello."}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <MessageBubble row={item} isMine={item.sender_id === viewer?.id} onRetry={() => retry(item.id)} />
        )}
      />
      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          placeholder="Write a message…"
          placeholderTextColor={colors.neutral[400]}
          value={text}
          onChangeText={setText}
          onFocus={() => scrollToEnd()}
          multiline
          textAlignVertical="center"
          submitBehavior="newline"
          accessibilityLabel="Message"
        />
        <SendButton onPress={handleSend} disabled={!canSend} />
      </View>
    </View>
  );
}

function MessageBubble({ row, isMine, onRetry }: { row: ChatRow; isMine: boolean; onRetry: () => void }) {
  const { data: sender } = useDevotee(row.sender_id);
  const time = new Date(row.created_at).toLocaleString();

  const bubble = (
    <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleTheirs, row.status === "failed" && styles.bubbleFailed]}>
      <Text style={[styles.bubbleAuthor, isMine && styles.bubbleAuthorMine]}>
        {sender ? formatDevoteeDisplayName(sender) : "…"}
      </Text>
      <Text style={[styles.bubbleText, isMine && styles.bubbleTextMine]}>{row.message}</Text>
      <Text style={[styles.bubbleMeta, isMine && styles.bubbleMetaMine]}>
        {time}
        {isMine ? (row.status === "sending" ? "  · Sending…" : row.status === "sent" ? "  ✓" : "") : ""}
      </Text>
    </View>
  );

  return (
    <View style={[styles.bubbleRow, isMine && styles.bubbleRowMine]}>
      {row.status === "failed" ? (
        <Pressable onPress={onRetry} accessibilityRole="button" accessibilityLabel="Message failed. Tap to retry" style={styles.failedWrap}>
          {bubble}
          <Text style={styles.failedText}>Failed – tap to retry</Text>
        </Pressable>
      ) : (
        bubble
      )}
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
    flexGrow: 1,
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
  bubbleFailed: {
    opacity: 0.6,
  },
  failedWrap: {
    alignItems: "flex-end",
    maxWidth: "80%",
  },
  failedText: {
    ...typography.caption,
    color: colors.semantic.danger,
    marginTop: spacing.xs,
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
  // A flex row at the bottom of the screen (never position: absolute): it
  // rides on top of the keyboard via the container's bottom padding.
  composer: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm + spacing.sm,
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
    borderRadius: SEND_BUTTON_SIZE / 2,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    minHeight: SEND_BUTTON_SIZE,
    // About 5 lines, then it scrolls inside.
    maxHeight: 23 * 5 + spacing.md * 2,
  },
});
