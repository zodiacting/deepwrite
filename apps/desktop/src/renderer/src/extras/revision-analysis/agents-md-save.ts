import { ref, type Ref } from "vue";
import {
  appendRevisionPreferenceToAgentsMd,
  type MaomaoxiezuoApi,
  type RevisionAnalysisResult
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";
import { formatError } from "../../i18n/errors";
import { uiMessage } from "../../ui-feedback";
import { mergeBookAgentsMd, type WritableBook } from "../../utils/bookAgentsMd";
const t = createScopedTranslator("extras.webnovelPolish");
export function createRevisionAgentsMdSave(
  api: () => MaomaoxiezuoApi,
  result: Ref<RevisionAnalysisResult | null>
) {
  const savingBookRules = ref(false);
  async function persistToBookAgentsMd(target: WritableBook): Promise<boolean> {
    if (savingBookRules.value) return false;
    const draft = result.value;
    if (!draft?.title.trim() || !draft.body.trim()) {
      uiMessage.info(t("emptyRule"));
      return false;
    }
    const entry = {
      title: draft.title,
      description: draft.description,
      body: draft.body
    };
    savingBookRules.value = true;
    try {
      const merged = await mergeBookAgentsMd(api(), { ...target }, (content) =>
        appendRevisionPreferenceToAgentsMd(content, entry)
      );
      if (!merged.ok) {
        uiMessage.error(
          t(merged.reason === "exceeds_limit" ? "exceedsLimit" : "emptyRule")
        );
        return false;
      }
      uiMessage.success(
        t(merged.truncatedEntry ? "rulesSavedTruncated" : "rulesSaved")
      );
      return true;
    } catch (error) {
      uiMessage.error(formatError(error, t("rulesFailed")));
      return false;
    } finally {
      savingBookRules.value = false;
    }
  }
  return { savingBookRules, persistToBookAgentsMd };
}
