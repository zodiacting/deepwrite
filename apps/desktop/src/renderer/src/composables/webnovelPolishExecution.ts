import { nextTick } from "vue";
import type { WritableBook } from "../utils/bookAgentsMd";
import type { WebnovelPolishRequest } from "./useWebnovelPolishSelection";
import type { AgentConversationController } from "./useAgentConversation";
import type { WebnovelPolishActionOptions } from "./useWebnovelPolishActions";
import { createScopedTranslator, locale } from "../i18n";
import { formatError } from "../i18n/errors";
import { uiMessage } from "../ui-feedback";
import { createEditorReferenceAttachment } from "../utils/editorTextReferences";
import { applyDualModelStageSlot } from "../utils/dualModelWorkflowPreferences";
const t = createScopedTranslator("extras.webnovelPolish");

function sameWritableBook(a: WritableBook, b: WritableBook): boolean {
  return a.workspaceType === b.workspaceType && a.id === b.id;
}

/** Loaded only when the author requests polish or saves a style anchor. */
export async function executeWebnovelPolishAction(
  options: WebnovelPolishActionOptions,
  request: WebnovelPolishRequest,
  book: WritableBook,
  controller: AgentConversationController | null
): Promise<void> {
  try {
    // Explicit author selection always keeps priority over automatic first-chapter derivation.
    if (request.action === "set_style_anchor") {
      const api = window.maomaoxiezuo;
      if (!api) throw new Error(t("unavailable"));
      const { saveBookStyleAnchor } = await import("../utils/bookAgentsMd");
      const result = await saveBookStyleAnchor(
        api,
        book,
        request.reference.text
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
      if (
        applyDualModelStageSlot(
          "drafting",
          controller.configuredModels?.value ?? [],
          {
            selectModel: options.selectModel ?? controller.selectModel,
            selectThinking:
              options.selectThinking ?? controller.selectThinkingLevel,
            selectTemperature:
              options.selectTemperature ?? controller.selectTemperature
          }
        )
      )
        await nextTick();
      await options.send([createEditorReferenceAttachment(request.reference)]);
    } finally {
      if (
        options.controller() === controller &&
        controller.sessionId.value === session &&
        sameWritableBook(options.book() ?? book, book) &&
        (!controller.draft.value || controller.draft.value === prompt)
      )
        controller.draft.value = previous;
    }
  } catch (error) {
    uiMessage.error(formatError(error, t("failed")));
  }
}
