import { Link } from "expo-router";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { formatDevoteeDisplayName, useDevotee } from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import type { ThreadableComment } from "./commentThread";

export function CommentRow({
  comment,
  isReply,
  isReplying,
  replyText,
  isSubmittingReply,
  onToggleReply,
  onChangeReplyText,
  onSubmitReply,
}: {
  comment: ThreadableComment;
  isReply: boolean;
  isReplying: boolean;
  replyText: string;
  isSubmittingReply: boolean;
  onToggleReply: () => void;
  onChangeReplyText: (text: string) => void;
  onSubmitReply: () => void;
}) {
  const { data: author } = useDevotee(comment.devotee_id);

  return (
    <View style={[styles.comment, isReply && styles.replyComment]}>
      <View style={styles.header}>
        <Text style={styles.author}>{author ? formatDevoteeDisplayName(author) : "…"}</Text>
        {author?.is_admin && (
          <View style={styles.adminBadge}>
            <Text style={styles.adminBadgeText}>Admin</Text>
          </View>
        )}
      </View>
      <Text style={styles.message}>{comment.message}</Text>
      <View style={styles.footer}>
        <Text style={styles.meta}>{new Date(comment.created_at).toLocaleString()}</Text>
        <View style={styles.actions}>
          <Pressable onPress={onToggleReply}>
            <Text style={styles.action}>{isReplying ? "Cancel" : "Reply"}</Text>
          </Pressable>
          {author?.is_admin && (
            <Link href="/contact-admin" asChild>
              <Pressable>
                <Text style={styles.action}>Message privately</Text>
              </Pressable>
            </Link>
          )}
        </View>
      </View>

      {isReplying && (
        <View style={styles.replyComposer}>
          <TextInput
            style={styles.replyInput}
            placeholder="Write a reply…"
            placeholderTextColor={colors.neutral[400]}
            value={replyText}
            onChangeText={onChangeReplyText}
            multiline
            autoFocus
          />
          <Pressable
            style={({ pressed }) => [styles.replySend, pressed && styles.replySendPressed]}
            onPress={onSubmitReply}
            disabled={isSubmittingReply || !replyText.trim()}
          >
            <Text style={styles.replySendText}>Send</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  comment: {
    backgroundColor: colors.card,
    borderRadius: radii.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  replyComment: {
    marginLeft: spacing.xl,
    marginTop: spacing.xs,
    backgroundColor: colors.neutral[50],
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  author: {
    ...typography.label,
    color: colors.saffron[700],
  },
  adminBadge: {
    backgroundColor: colors.gold[200],
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 1,
  },
  adminBadgeText: {
    ...typography.label,
    color: colors.gold[800],
  },
  message: {
    ...typography.body,
    color: colors.text,
    marginTop: spacing.xs,
  },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: spacing.xs,
  },
  meta: {
    ...typography.caption,
    color: colors.neutral[400],
  },
  actions: {
    flexDirection: "row",
    gap: spacing.md,
  },
  action: {
    ...typography.label,
    color: colors.saffron[600],
  },
  replyComposer: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.sm,
    alignItems: "flex-end",
  },
  replyInput: {
    flex: 1,
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    maxHeight: 90,
  },
  replySend: {
    backgroundColor: colors.saffron[500],
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  replySendPressed: {
    backgroundColor: colors.saffron[600],
  },
  replySendText: {
    ...typography.bodyMedium,
    color: colors.card,
  },
});
