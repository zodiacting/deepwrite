import { shallowRef, watch } from "vue";
import type { SystemEventEnvelope } from "@maomaoxiezuo/contracts";
import type { AgentConversationController } from "./useAgentConversation";

type Source = {
  bookId: string;
  conversation: Pick<
    AgentConversationController,
    | "sessionId"
    | "isBusy"
    | "hasPendingEditReview"
    | "messages"
    | "acceptsRunEvent"
  >;
};
type Request = {
  bookId: string;
  sessionId: string;
  runId: string;
  toolCallId: string;
};

/** Only successful parent tool calls in the active original can request a handoff. */
export function createScriptAdaptationRequests(ports: {
  source(): Source | undefined;
  start(
    bookId: string,
    options: {
      preferExisting: true;
      teamMode: "team";
      handoffId: string;
      isCurrent: () => boolean;
      writingTask?: string;
    }
  ): Promise<void>;
  warn(error: unknown): void;
}) {
  const pending = shallowRef<Request>();
  const handled = new Set<string>();
  let disposed = false;
  const stop = watch(
    () => {
      const source = ports.source();
      const request = pending.value;
      return {
        source,
        request,
        busy: source?.conversation.isBusy.value,
        review: source?.conversation.hasPendingEditReview.value,
        outcome:
          request &&
          source?.conversation.messages.value.find(
            (message) =>
              message.role === "assistant" && message.runId === request.runId
          )?.status
      };
    },
    ({ source, request, busy, review, outcome }) => {
      if (!request) return;
      if (
        !source ||
        source.bookId !== request.bookId ||
        source.conversation.sessionId.value !== request.sessionId
      ) {
        pending.value = undefined;
        return;
      }
      if (busy) return;
      if (outcome !== "completed") {
        pending.value = undefined;
        return;
      }
      if (review) return;
      pending.value = undefined;
      const args = source.conversation.messages.value
        .find(
          (message) =>
            message.role === "assistant" && message.runId === request.runId
        )
        ?.toolCalls?.find(
          (tool) =>
            tool.id === request.toolCallId &&
            tool.name === "open_adaptation_workspace"
        )?.args;
      const task =
        args && typeof args === "object" && "writing_task" in args
          ? args.writing_task
          : undefined;
      void ports
        .start(request.bookId, {
          preferExisting: true,
          teamMode: "team",
          handoffId: request.runId,
          ...(typeof task === "string" && task.trim() && task.length <= 12000
            ? { writingTask: task }
            : {}),
          isCurrent: () => {
            const current = ports.source();
            return (
              !disposed &&
              current?.bookId === request.bookId &&
              current.conversation === source.conversation &&
              current.conversation.sessionId.value === request.sessionId &&
              !current.conversation.isBusy.value &&
              !current.conversation.hasPendingEditReview.value
            );
          }
        })
        .catch(ports.warn);
    },
    { flush: "post" }
  );
  return {
    handleEvent(event: SystemEventEnvelope) {
      if (
        disposed ||
        event.type !== "tool.execution_completed" ||
        event.payload.toolName !== "open_adaptation_workspace" ||
        event.payload.isError
      )
        return;
      const source = ports.source();
      if (
        !source ||
        !source.conversation.acceptsRunEvent(
          event.payload.sessionId,
          event.payload.runId
        )
      )
        return;
      const key = `${event.payload.sessionId}:${event.payload.runId}`;
      if (handled.has(key)) return;
      handled.add(key);
      if (handled.size > 256) handled.delete(handled.values().next().value!);
      pending.value = {
        bookId: source.bookId,
        sessionId: event.payload.sessionId,
        runId: event.payload.runId,
        toolCallId: event.payload.toolCallId
      };
    },
    dispose() {
      disposed = true;
      stop();
      pending.value = undefined;
    }
  };
}
