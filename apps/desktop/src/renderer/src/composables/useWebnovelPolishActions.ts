import { ref } from "vue";
import { createScopedTranslator } from "../i18n";
import { uiMessage } from "../ui-feedback";
import { formatError } from "../i18n/errors";
import type { WritableBook } from "../utils/bookAgentsMd";
import type { WebnovelPolishRequest } from "./useWebnovelPolishSelection";
import type { AgentConversationController } from "./useAgentConversation";
const t = createScopedTranslator("extras.webnovelPolish");

export interface WebnovelPolishActionOptions {
  book(): WritableBook | null;
  controller(): AgentConversationController | null;
  busy(): boolean;
}

export function useWebnovelPolishActions(options: WebnovelPolishActionOptions) {
  const pending = ref(false);
  async function dispatch(request: WebnovelPolishRequest) {
    const book = options.book();
    if (!book) return;
    if (pending.value || options.busy()) {
      uiMessage.info(t("busy"));
      return;
    }
    const controller = options.controller();
    const session = controller?.sessionId.value;
    const role = controller?.conversationRole.value;
    const isCurrent = () => {
      const live = options.book();
      return (
        live?.id === book.id &&
        live.workspaceType === book.workspaceType &&
        options.controller() === controller &&
        controller?.sessionId.value === session &&
        controller?.conversationRole.value === role &&
        request.isCurrent()
      );
    };
    pending.value = true;
    try {
      const { executeWebnovelPolishAction } =
        await import("./webnovelPolishExecution");
      if (!isCurrent()) {
        uiMessage.info(t("selectionChanged"));
        return;
      }
      await executeWebnovelPolishAction(request, book, controller, isCurrent);
    } catch (error) {
      uiMessage.error(formatError(error, t("failed")));
    } finally {
      pending.value = false;
    }
  }
  return { pending, dispatch };
}
