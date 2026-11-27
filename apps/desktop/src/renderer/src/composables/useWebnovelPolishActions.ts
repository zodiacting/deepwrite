import { ref } from "vue";
import {
  upsertStyleAnchorInAgentsMd,
  type UserPromptAttachment
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator, locale } from "../i18n";
import { formatError } from "../i18n/errors";
import { uiMessage } from "../ui-feedback";
import {
  mergeBookAgentsMd,
  writableBookKey,
  type WritableBook
} from "../utils/bookAgentsMd";
import { createEditorReferenceAttachment } from "../utils/editorTextReferences";
import type { WebnovelPolishRequest } from "./useWebnovelPolishSelection";
import type { AgentConversationController } from "./useAgentConversation";
const t = createScopedTranslator("extras.webnovelPolish");

export function useWebnovelPolishActions(options: {
  book(): WritableBook | null;
  controller(): AgentConversationController | null;
  busy(): boolean;
  send(attachments: UserPromptAttachment[]): Promise<unknown>;
}) {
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
      if (request.action === "set_style_anchor") {
        const api = window.maomaoxiezuo;
        if (!api) throw new Error(t("unavailable"));
        const result = await mergeBookAgentsMd(api, book, (content) =>
          upsertStyleAnchorInAgentsMd(content, request.reference.text)
        );
        if (!result.ok) {
          uiMessage.error(
            t(
              result.reason === "exceeds_limit"
                ? "exceedsLimit"
                : "selectAnchorFirst"
            )
          );
          return;
        }
        uiMessage.success(
          t(result.truncatedExcerpt ? "anchorSavedTruncated" : "anchorSaved")
        );
        return;
      }
      if (
        !controller ||
        controller.isBusy.value ||
        controller.hasPendingEditReview.value
      ) {
        uiMessage.info(t("busy"));
        return;
      }
      const { buildWebnovelPolishPrompt } =
        await import("../utils/webnovelPolishPrompts");
      const prompt = buildWebnovelPolishPrompt(request.action, {
        selectedText: request.reference.text,
        locale: locale.value
      });
      const previous = controller.draft.value;
      const session = controller.sessionId.value;
      controller.draft.value = prompt;
      try {
        if (!controller.canSend.value) {
          uiMessage.info(t("cannotSend"));
          return;
        }
        await options.send([
          createEditorReferenceAttachment(request.reference)
        ]);
      } finally {
        if (
          options.controller() === controller &&
          controller.sessionId.value === session &&
          writableBookKey(options.book() ?? book) === writableBookKey(book) &&
          (!controller.draft.value || controller.draft.value === prompt)
        )
          controller.draft.value = previous;
      }
    } catch (error) {
      uiMessage.error(formatError(error, t("failed")));
    } finally {
      pending.value = false;
    }
  }
  return { pending, dispatch };
}
