import type { WritableBook } from "../utils/bookAgentsMd";
import type { WebnovelPolishRequest } from "./useWebnovelPolishSelection";
import type { AgentConversationController } from "./useAgentConversation";
import { createScopedTranslator, locale } from "../i18n";
import { formatError } from "../i18n/errors";
import { uiMessage } from "../ui-feedback";
import { createEditorReferenceAttachment } from "../utils/editorTextReferences";
const t = createScopedTranslator("extras.webnovelPolish");

/** Loaded only when the author requests polish or saves a style anchor. */
export async function executeWebnovelPolishAction(
  request: WebnovelPolishRequest,
  book: WritableBook,
  controller: AgentConversationController | null,
  isCurrent: () => boolean
): Promise<void> {
  try {
    // Explicit author selection always keeps priority over automatic first-chapter derivation.
    if (request.action === "set_style_anchor") {
      const api = window.maomaoxiezuo;
      if (!api) throw new Error(t("unavailable"));
      const { saveBookStyleAnchor } = await import("../utils/bookAgentsMd");
      if (!isCurrent()) {
        uiMessage.info(t("selectionChanged"));
        return;
      }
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
    if (["planning", "review"].includes(controller.conversationRole.value)) {
      uiMessage.info(t("useDrafting"));
      return;
    }
    const { buildWebnovelPolishPrompt } =
      await import("../utils/webnovelPolishPrompts");
    const prompt = buildWebnovelPolishPrompt(request.action, {
      selectedText: request.reference.text,
      screenplay: book.workspaceType === "script",
      locale: locale.value
    });
    if (!isCurrent()) {
      uiMessage.info(t("selectionChanged"));
      return;
    }
    if (!controller.followUps.canSendNow.value) {
      uiMessage.info(t("cannotSend"));
      return;
    }
    const run = await controller.followUps.dispatchEditorSelection(
      prompt,
      createEditorReferenceAttachment(request.reference),
      isCurrent
    );
    if (!run && !controller.conversationError.value)
      uiMessage.info(t(isCurrent() ? "failed" : "selectionChanged"));
  } catch (error) {
    uiMessage.error(formatError(error, t("failed")));
  }
}
