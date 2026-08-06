export type ThreadableComment = {
  id: string;
  devotee_id: string;
  message: string;
  parent_comment_id: string | null;
  created_at: string;
};

export type ThreadItem<T extends ThreadableComment> = {
  comment: T;
  isReply: boolean;
};

/**
 * Flattens a comment list into top-level comments each immediately followed
 * by their direct replies — one level of nesting only (a reply to a reply
 * still attaches to the original top-level comment), matching the "reply to
 * a specific comment" feature rather than full recursive threading.
 */
export function buildCommentThread<T extends ThreadableComment>(comments: T[]): ThreadItem<T>[] {
  const topLevel = comments.filter((c) => !c.parent_comment_id);
  const repliesByParent = new Map<string, T[]>();
  for (const comment of comments) {
    if (!comment.parent_comment_id) continue;
    const list = repliesByParent.get(comment.parent_comment_id) ?? [];
    list.push(comment);
    repliesByParent.set(comment.parent_comment_id, list);
  }

  const items: ThreadItem<T>[] = [];
  for (const top of topLevel) {
    items.push({ comment: top, isReply: false });
    for (const reply of repliesByParent.get(top.id) ?? []) {
      items.push({ comment: reply, isReply: true });
    }
  }
  return items;
}
