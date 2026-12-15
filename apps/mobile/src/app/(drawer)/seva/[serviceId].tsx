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
  useAddServiceComment,
  useApplyToService,
  useMyVolunteerRow,
  useProfile,
  useService,
  useServiceComments,
  useServiceConfirmedCount,
  useCan,
} from "@space-kharagpur/api";
import { colors, radii, spacing, typography } from "@space-kharagpur/ui";
import { CommentRow } from "../../../components/CommentRow";
import { buildCommentThread } from "../../../components/commentThread";
import { usePullToRefresh } from "../../../hooks/usePullToRefresh";

type ApplyState = "admin" | "closed" | "apply-confirm" | "apply-request" | "apply-pending" | "rejected" | "already-applied";

export default function ServiceDetailScreen() {
  const refreshControl = usePullToRefresh();
  const { serviceId } = useLocalSearchParams<{ serviceId: string }>();
  const { devotee } = useProfile();
  const canManage = useCan().can("manage_seva");
  const { data: service, isLoading: isServiceLoading } = useService(serviceId);
  const { data: myRow } = useMyVolunteerRow(serviceId, devotee?.id);
  const { data: confirmedCount } = useServiceConfirmedCount(serviceId);
  const { data: comments } = useServiceComments(serviceId);
  const applyMutation = useApplyToService();
  const addComment = useAddServiceComment();
  const [message, setMessage] = useState("");
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");

  if (isServiceLoading || !service) {
    return (
      <View style={styles.centered}>
        <Text style={typography.body}>Loading…</Text>
      </View>
    );
  }

  // Admins are implicitly part of every seva already (the standing
  // unrestricted-access rule) — they never see the apply/enroll flow.
  const isFull = service.capacity != null && (confirmedCount ?? 0) >= service.capacity;
  let applyState: ApplyState;
  if (canManage) {
    applyState = "admin";
  } else if (service.type === "closed") {
    applyState = "closed";
  } else if (!myRow) {
    applyState = isFull ? "apply-request" : "apply-confirm";
  } else if (myRow.status === "pending") {
    applyState = "apply-pending";
  } else if (myRow.status === "rejected") {
    applyState = "rejected";
  } else {
    applyState = "already-applied";
  }

  const canComment = canManage || Boolean(myRow);
  const threadItems = buildCommentThread(comments ?? []);

  const handleApply = () => {
    if (!devotee) return;
    applyMutation.mutate(
      { serviceId: service.id, devoteeId: devotee.id },
      {
        onError: (error) => {
          Alert.alert("Couldn't apply", error instanceof Error ? error.message : "Please try again.");
        },
      },
    );
  };

  const handleSendComment = () => {
    if (!devotee || !message.trim()) return;
    addComment.mutate(
      { serviceId: service.id, devoteeId: devotee.id, message: message.trim() },
      {
        onSuccess: () => setMessage(""),
        onError: (error) => {
          Alert.alert("Couldn't send comment", error instanceof Error ? error.message : "Please try again.");
        },
      },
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
        serviceId: service.id,
        devoteeId: devotee.id,
        message: replyText.trim(),
        parentCommentId: replyingToId,
      },
      {
        onSuccess: () => {
          setReplyText("");
          setReplyingToId(null);
        },
        onError: (error) => {
          Alert.alert("Couldn't send reply", error instanceof Error ? error.message : "Please try again.");
        },
      },
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
    >
      <Stack.Screen
        options={{
          title: service.title,
          headerRight: canManage
            ? () => (
                <Link
                  href={{ pathname: "/seva/create", params: { serviceId: service.id } }}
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
        data={canComment ? threadItems : []}
        keyExtractor={(item) => item.comment.id}
        ListHeaderComponent={
          <View>
            <Text style={styles.title}>{service.title}</Text>
            {service.description ? <Text style={styles.description}>{service.description}</Text> : null}
            {service.capacity != null ? (
              <Text style={styles.capacity}>
                Capacity: {service.capacity} (soft limit)
                {confirmedCount != null ? ` — ${confirmedCount} confirmed` : ""}
              </Text>
            ) : null}
            {service.deadline ? (
              <Text style={styles.capacity}>Deadline: {new Date(service.deadline).toLocaleString()}</Text>
            ) : null}

            <ApplyControl state={applyState} isSubmitting={applyMutation.isPending} onApply={handleApply} />

            <Text style={styles.commentsHeading}>Comments</Text>
            {!canComment && (
              <Text style={styles.commentsGate}>Comments are visible to devotees enrolled in this seva.</Text>
            )}
          </View>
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
      {canComment && (
        <View style={styles.composer}>
          <TextInput
            style={styles.input}
            placeholder="Add a comment…"
            placeholderTextColor={colors.neutral[400]}
            value={message}
            onChangeText={setMessage}
            multiline
          />
          <SendButton onPress={handleSendComment} disabled={addComment.isPending || !message.trim()} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

function ApplyControl({
  state,
  isSubmitting,
  onApply,
}: {
  state: ApplyState;
  isSubmitting: boolean;
  onApply: () => void;
}) {
  switch (state) {
    case "admin":
      return (
        <View style={[styles.statusBadge, { backgroundColor: colors.gold[50] }]}>
          <Text style={[styles.statusBadgeText, { color: colors.gold[700] }]}>
            Admin — full access to this seva
          </Text>
        </View>
      );
    case "closed":
      return (
        <View style={[styles.statusBadge, { backgroundColor: colors.neutral[200] }]}>
          <Text style={[styles.statusBadgeText, { color: colors.neutral[600] }]}>
            Closed — no longer accepting volunteers
          </Text>
        </View>
      );
    case "apply-pending":
      return (
        <View style={[styles.statusBadge, { backgroundColor: colors.gold[100] }]}>
          <Text style={[styles.statusBadgeText, { color: colors.gold[700] }]}>
            Application pending admin approval
          </Text>
        </View>
      );
    case "rejected":
      return (
        <View style={[styles.statusBadge, { backgroundColor: colors.neutral[200] }]}>
          <Text style={[styles.statusBadgeText, { color: colors.semantic.danger }]}>
            Your application for this seva was not approved
          </Text>
        </View>
      );
    case "already-applied":
      return (
        <View style={[styles.statusBadge, { backgroundColor: colors.saffron[100] }]}>
          <Text style={[styles.statusBadgeText, { color: colors.saffron[700] }]}>You're confirmed ✓</Text>
        </View>
      );
    case "apply-request":
      return (
        <View>
          <Text style={styles.requestHint}>
            This seva is at capacity — applying now sends a request that needs admin approval.
          </Text>
          <Pressable
            style={({ pressed }) => [styles.applyButton, pressed && styles.applyButtonPressed]}
            onPress={onApply}
            disabled={isSubmitting}
          >
            <Text style={styles.applyButtonText}>
              {isSubmitting ? "Requesting…" : "Request to join this seva"}
            </Text>
          </Pressable>
        </View>
      );
    case "apply-confirm":
    default:
      return (
        <Pressable
          style={({ pressed }) => [styles.applyButton, pressed && styles.applyButtonPressed]}
          onPress={onApply}
          disabled={isSubmitting}
        >
          <Text style={styles.applyButtonText}>{isSubmitting ? "Applying…" : "Apply for this seva"}</Text>
        </Pressable>
      );
  }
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
  title: {
    ...typography.h1,
    color: colors.text,
  },
  description: {
    ...typography.body,
    color: colors.neutral[600],
    marginTop: spacing.sm,
  },
  capacity: {
    ...typography.caption,
    color: colors.neutral[500],
    marginTop: spacing.xs,
  },
  requestHint: {
    ...typography.caption,
    color: colors.gold[700],
    marginTop: spacing.lg,
    marginBottom: spacing.xs,
  },
  applyButton: {
    marginTop: spacing.lg,
    backgroundColor: colors.saffron[500],
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  applyButtonPressed: {
    backgroundColor: colors.saffron[600],
  },
  applyButtonText: {
    ...typography.bodyMedium,
    color: colors.card,
  },
  statusBadge: {
    marginTop: spacing.lg,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
  },
  statusBadgeText: {
    ...typography.bodyMedium,
  },
  commentsHeading: {
    ...typography.h3,
    color: colors.text,
    marginTop: spacing.xxl,
    marginBottom: spacing.sm,
  },
  commentsGate: {
    ...typography.caption,
    color: colors.neutral[500],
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
