import { useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { KeyboardAvoidingView } from "../../../components/keyboard";
import { SendButton } from "../../../components/SendButton";
import { Link, Stack, useLocalSearchParams } from "expo-router";
import {
  useAddNotificationComment,
  useMarkVolunteerCompleted,
  useMyVolunteerRow,
  useNotification,
  useNotificationComments,
  useProfile,
  useCan,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { CommentRow } from "../../../components/CommentRow";
import { buildCommentThread } from "../../../components/commentThread";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";

/** The typed text stays in the box, so the user can just tap Send again. */
function showSendError(error: unknown) {
  Alert.alert("Couldn't send your reply", error instanceof Error ? error.message : "Please check your connection and try again.");
}

export default function NotificationDetailScreen() {
  const refreshControl = usePullToRefresh();
  const { notificationId } = useLocalSearchParams<{ notificationId: string }>();
  const { devotee } = useProfile();
  const canManage = useCan().can("manage_announcements");
  const { data: notification, isLoading } = useNotification(notificationId);
  const { data: comments } = useNotificationComments(notificationId);
  const addComment = useAddNotificationComment();
  const markCompleted = useMarkVolunteerCompleted();
  const [message, setMessage] = useState("");
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");

  const isPersonalReminder =
    notification?.type === "reminder" &&
    notification.recipient_devotee_id === devotee?.id &&
    Boolean(notification.service_id);
  const { data: volunteerRow } = useMyVolunteerRow(
    isPersonalReminder ? (notification?.service_id ?? undefined) : undefined,
    devotee?.id,
  );

  if (isLoading || !notification) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>Loading…</Text>
      </View>
    );
  }

  const threadItems = buildCommentThread(comments ?? []);

  const handleMarkCompleted = () => {
    if (!volunteerRow) return;
    markCompleted.mutate(volunteerRow.id);
  };

  const handleSend = () => {
    if (!devotee || !message.trim()) return;
    addComment.mutate(
      { notificationId: notification.id, devoteeId: devotee.id, message: message.trim() },
      { onSuccess: () => setMessage(""), onError: showSendError },
    );
  };

  const handleToggleReply = (commentId: string) => {
    setReplyingToId((current) => (current === commentId ? null : commentId));
    setReplyText("");
  };

  const handleSubmitReply = () => {
    if (!devotee || !replyText.trim() || !replyingToId) return;
    addComment.mutate(
      {
        notificationId: notification.id,
        devoteeId: devotee.id,
        message: replyText.trim(),
        parentCommentId: replyingToId,
      },
      {
        onSuccess: () => {
          setReplyText("");
          setReplyingToId(null);
        },
        onError: showSendError,
      },
    );
  };

  return (
    <KeyboardAvoidingView style={styles.container}>
      <Stack.Screen
        options={{
          title: notification.type === "reminder" ? "Reminder" : "Announcement",
          headerRight: canManage
            ? () => (
                <Link
                  href={{ pathname: "/notifications/compose", params: { notificationId: notification.id } }}
                  asChild
                >
                  <Pressable>
                    <Text style={{ ...typography.label, color: colors.saffron[600] }}>Edit</Text>
                  </Pressable>
                </Link>
              )
            : undefined,
        }}
      />
      <FlatList
        refreshControl={refreshControl}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        data={threadItems}
        keyExtractor={(item) => item.comment.id}
        ListHeaderComponent={
          <View>
            <Text style={styles.message}>{notification.message}</Text>
            <Text style={styles.meta}>{new Date(notification.created_at).toLocaleString()}</Text>
            {notification.service_id ? (
              <Link
                href={{ pathname: "/seva/[serviceId]", params: { serviceId: notification.service_id } }}
                asChild
              >
                <Pressable style={styles.linkChip}>
                  <Text style={styles.linkChipText}>View related seva →</Text>
                </Pressable>
              </Link>
            ) : null}
            {notification.yatra_id ? (
              <Link href="/yatras" asChild>
                <Pressable style={styles.linkChip}>
                  <Text style={styles.linkChipText}>View related yatra →</Text>
                </Pressable>
              </Link>
            ) : null}
            {isPersonalReminder && volunteerRow && !volunteerRow.completed_at ? (
              <Pressable
                style={({ pressed }) => [styles.completeButton, pressed && styles.completeButtonPressed]}
                onPress={handleMarkCompleted}
                disabled={markCompleted.isPending}
              >
                <Text style={styles.completeButtonText}>
                  {markCompleted.isPending ? "Saving…" : "Mark as completed"}
                </Text>
              </Pressable>
            ) : null}
            {isPersonalReminder && volunteerRow?.completed_at ? (
              <View style={styles.completedBadge}>
                <Text style={styles.completedBadgeText}>Completed ✓ — reminders stopped</Text>
              </View>
            ) : null}
            <Text style={styles.repliesHeading}>Replies</Text>
          </View>
        }
        ListEmptyComponent={
          <Text style={[typography.caption, { color: colors.neutral[400] }]}>
            No replies yet — be the first to ask a question.
          </Text>
        }
        renderItem={({ item }) => (
          <CommentRow
            comment={item.comment}
            isReply={item.isReply}
            isReplying={replyingToId === item.comment.id}
            replyText={replyingToId === item.comment.id ? replyText : ""}
            isSubmittingReply={addComment.isPending}
            onToggleReply={() => handleToggleReply(item.comment.id)}
            onChangeReplyText={setReplyText}
            onSubmitReply={handleSubmitReply}
          />
        )}
      />
      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          placeholder="Reply to everyone…"
          placeholderTextColor={colors.neutral[400]}
          value={message}
          onChangeText={setMessage}
          multiline
        />
        <SendButton onPress={handleSend} disabled={addComment.isPending || !message.trim()} />
      </View>
    </KeyboardAvoidingView>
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
  },
  list: {
    flex: 1,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.sm,
    paddingBottom: spacing.huge,
  },
  message: {
    ...typography.h2,
    color: colors.text,
  },
  meta: {
    ...typography.caption,
    color: colors.neutral[400],
    marginTop: spacing.sm,
  },
  linkChip: {
    marginTop: spacing.md,
    alignSelf: "flex-start",
    backgroundColor: colors.saffron[100],
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  linkChipText: {
    ...typography.label,
    color: colors.saffron[700],
  },
  repliesHeading: {
    ...typography.h3,
    color: colors.text,
    marginTop: spacing.xxl,
    marginBottom: spacing.sm,
  },
  completeButton: {
    marginTop: spacing.lg,
    alignSelf: "flex-start",
    backgroundColor: colors.saffron[500],
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  completeButtonPressed: {
    backgroundColor: colors.saffron[600],
  },
  completeButtonText: {
    ...typography.bodyMedium,
    color: colors.card,
  },
  completedBadge: {
    marginTop: spacing.lg,
    alignSelf: "flex-start",
    backgroundColor: colors.gold[50],
    borderRadius: radii.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  completedBadgeText: {
    ...typography.label,
    color: colors.gold[700],
  },
  composer: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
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
    borderRadius: 24,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    minHeight: 48,
    maxHeight: 23 * 5 + spacing.md * 2,
  },
});
