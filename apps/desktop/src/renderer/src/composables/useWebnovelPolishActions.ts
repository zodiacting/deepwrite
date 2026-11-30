import { ref } from "vue";
import type {
  ThinkingLevel,
  UserPromptAttachment
} from "@maomaoxiezuo/contracts/renderer";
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
  send(attachments: UserPromptAttachment[]): Promise<unknown>;
  selectModel?: (modelId: string) => void;
  selectThinking?: (level: ThinkingLevel) => void;
  selectTemperature?: (temperature: number) => void;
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
    pending.value = true;
    try {
      const { executeWebnovelPolishAction } =
        await import("./webnovelPolishExecution");
      await executeWebnovelPolishAction(options, request, book, controller);
    } catch (error) {
      uiMessage.error(formatError(error, t("failed")));
    } finally {
      pending.value = false;
    }
  }
  return { pending, dispatch };
}
