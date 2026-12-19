import { computed, onBeforeUnmount, ref, watch } from "vue";
import type { ModelSettings } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { uiMessage } from "../ui-feedback";
import { useAgentConversation } from "./useAgentConversation";
import { lastAssistantMessage } from "../utils/conversationMessageLookup";
const t = createScopedTranslator("components.longWorkspaceModule");
export function useIncubatorChat(
  props: { settings: ModelSettings | null; verify: () => Promise<boolean> },
  setBusy: (value: boolean) => void
) {
  const checking = ref(false);
  const api = window.maomaoxiezuo;
  // Ephemeral controller: no persistence adapter, workspace, shared history or search.
  const chat = useAgentConversation({ api: () => api });
  const unsubscribe = api?.events?.subscribe(chat.handleEvent);
  let disposed = false;
  onBeforeUnmount(() => {
    disposed = true;
    unsubscribe?.();
    chat.dispose();
  });
  const busy = computed(() => checking.value || chat.isBusy.value);
  watch(busy, setBusy, { flush: "sync" });
  const available = computed(
    () => props.settings?.models.filter((m) => m.enabled !== false) ?? []
  );
  watch(
    available,
    (models) => {
      // Only the maintenance build exposes desk. Preserve its configured default.
      // The controller keeps a valid selection across subsequent refreshes.
      chat.applyModelSettings(
        api?.fusionLibrary?.desk && props.settings
          ? props.settings
          : { models, defaultModelId: models[0]?.id ?? "" }
      );
    },
    { immediate: true }
  );
  watch(chat.conversationError, (error) => {
    if (error) uiMessage.error(error);
  });
  const models = computed(() =>
    available.value.map((m) => ({ value: m.id, label: m.label }))
  );
  const reply = computed(() => lastAssistantMessage(chat.messages.value, true));
  async function send(
    prompt: string,
    follow?: { sessionId: string; modelId: string }
  ) {
    const modelId = chat.selectedModelId.value;
    if (disposed || busy.value || !modelId) return;
    checking.value = true;
    try {
      if (!(await props.verify())) throw new Error();
      if (disposed) return;
      // Verification is async. A fallback is for the next click, not this request.
      if (
        chat.selectedModelId.value !== modelId ||
        !available.value.some((m) => m.id === modelId)
      )
        throw new Error();
      if (follow) {
        if (
          chat.sessionId.value !== follow.sessionId ||
          modelId !== follow.modelId ||
          reply.value?.status !== "completed"
        )
          throw new Error();
      } else chat.newConversation();
      chat.draft.value = prompt;
      await chat.sendAssistantMessage({
        agentId: "chat-normal",
        profileId: "default",
        input: {}
      });
      return !chat.conversationError.value;
    } catch {
      uiMessage.error(t("incRunFailed"));
    } finally {
      checking.value = false;
    }
  }
  let cancelWait: (() => void) | undefined;
  function waitForReply() {
    if (!busy.value) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      const finish = (failed = false) => {
        stop();
        cancelWait = undefined;
        if (failed) reject(new Error("Interrupted"));
        else resolve();
      };
      // The shared Agent conversation owns the idle deadline and understands
      // tool activity, approval pauses, compaction and user-requested stops.
      // This feature must not impose a shorter wall-clock deadline of its own.
      const stop = watch(busy, (v) => {
        if (!v) finish();
      });
      cancelWait = () => finish(true);
    });
  }
  onBeforeUnmount(() => cancelWait?.());
  return { chat, busy, models, reply, send, waitForReply };
}
