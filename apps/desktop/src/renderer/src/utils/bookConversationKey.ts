import type { AgentConversationController } from "../composables/useAgentConversation";
import type { LongConversationRole } from "@maomaoxiezuo/contracts";

export function shortBookConversationKey(bookId: string): string {
  return `${bookId}:chat`;
}

export function longBookConversationKey(bookId: string): string {
  return `long:${encodeURIComponent(bookId)}:chat`;
}

/** Separate planning and drafting runtime state while retaining the book history scope. */
export function roleConversationKey(
  key: string,
  role: Exclude<LongConversationRole, "auto">
): string {
  return `${key}:role:${role}`;
}

/** Role controllers share the existing durable book-history scope. */
export function conversationHistoryOwnerKey(key: string): string {
  return key.replace(/:role:(?:planning|drafting|review)$/u, "");
}

/** Older workspace coordinators may still request historical stage keys. */
export function canonicalBookConversationKey(
  key: string,
  scope: string
): string {
  if (/:role:(?:planning|drafting|review)$/u.test(key)) return key;
  if (scope.startsWith("book:") && key.startsWith(`${scope.slice(5)}:`)) {
    return shortBookConversationKey(scope.slice(5));
  }
  if (
    scope.startsWith("long:") &&
    key.startsWith(`long:${encodeURIComponent(scope.slice(5))}:`)
  ) {
    return longBookConversationKey(scope.slice(5));
  }
  return key;
}

export function hasBusyBookConversation(
  entries: Iterable<
    readonly [string, Pick<AgentConversationController, "isBusy">]
  >,
  bookId: string
): boolean {
  for (const [key, conversation] of entries) {
    if (
      (key === shortBookConversationKey(bookId) ||
        key.startsWith(`${bookId}:expert_`)) &&
      conversation.isBusy.value
    )
      return true;
  }
  return false;
}
