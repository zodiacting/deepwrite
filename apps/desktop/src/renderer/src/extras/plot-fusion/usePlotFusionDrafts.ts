import { shallowRef, watch, type ShallowRef } from "vue";
import type {
  PlotFusionCommittedTurn,
  PlotFusionDraftTarget,
  PlotFusionPatch,
  PlotFusionSession
} from "@maomaoxiezuo/contracts/renderer";
import { uiMessage } from "../../ui-feedback";
import { t } from "./messages";
import {
  adoptAssistantDraft,
  replaceDraftTarget,
  saveEditedDraft
} from "./plotFusionDrafts";

export function usePlotFusionDrafts(
  session: ShallowRef<PlotFusionSession | undefined>,
  patch: (changes: PlotFusionPatch) => void,
  locked: Readonly<{ value: boolean }>,
  commitDraft: (changes: PlotFusionPatch) => Promise<boolean>
) {
  const editBuffers = new Map<string, string>();
  let sequence = 0;
  const draftTarget = shallowRef<PlotFusionDraftTarget>();
  const replacementPreview = shallowRef<{
    draftId: string;
    turnId: string;
    version: number;
    sessionId: string;
    before: string;
    after: string;
  }>();
  watch(
    () => [session.value?.sessionId, session.value?.activeDraftId].join(":"),
    () => {
      sequence++;
      draftTarget.value = undefined;
      replacementPreview.value = undefined;
    },
    { flush: "sync" }
  );
  function adoptDraft(content: string, sourceTurnId?: string) {
    const current = session.value;
    if (!current) return;
    const update = adoptAssistantDraft(current, content, sourceTurnId);
    if (update) patch(update);
  }
  async function saveDraft(content: string) {
    const current = session.value;
    if (!current) return;
    const update = saveEditedDraft(current, content);
    return update ? commitDraft(update) : false;
  }
  function selectDraft(id: string) {
    if (session.value?.drafts.some((draft) => draft.draftId === id))
      patch({ activeDraftId: id });
  }
  function setDraftTarget(target: PlotFusionDraftTarget) {
    if (locked.value || session.value?.activeDraftId !== target.draftId) return;
    sequence++;
    draftTarget.value = Object.freeze({ ...target });
    replacementPreview.value = undefined;
  }
  function clearDraftTarget() {
    if (locked.value) return;
    sequence++;
    draftTarget.value = undefined;
    replacementPreview.value = undefined;
  }
  async function previewReplacement(turn: PlotFusionCommittedTurn) {
    if (locked.value) return;
    const ticket = ++sequence;
    const snapshot = turn.draftTargetSnapshot;
    const current = session.value;
    const draft = current?.drafts.find(
      (d) => d.draftId === current.activeDraftId
    );
    if (
      !snapshot ||
      !draft ||
      snapshot.sessionId !== current?.sessionId ||
      snapshot.turnId !== turn.turnId ||
      snapshot.draftId !== draft.draftId ||
      snapshot.version !== draft.version ||
      !current.turns.some(
        (t) => t.turnId === turn.turnId && t.runId === turn.runId
      )
    )
      return uiMessage.warning(t("targetStale"));
    const { start, end } = snapshot;
    const text = draft.content.slice(start, end);
    const hash = Array.from(
      new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
      ),
      (b) => b.toString(16).padStart(2, "0")
    ).join("");
    if (ticket !== sequence || locked.value) return;
    if (
      !text ||
      hash !== snapshot.targetHash ||
      end > draft.content.length ||
      session.value?.drafts.find((d) => d.draftId === draft.draftId)
        ?.content !== draft.content
    )
      return uiMessage.warning(t("targetStale"));
    draftTarget.value = Object.freeze({
      draftId: draft.draftId,
      start,
      end,
      text,
      before: draft.content.slice(Math.max(0, start - 600), start),
      after: draft.content.slice(end, end + 600)
    });
    replacementPreview.value = {
      sessionId: current.sessionId,
      turnId: turn.turnId,
      draftId: draft.draftId,
      version: draft.version,
      before: text,
      after: turn.assistantContent.trim()
    };
  }
  async function confirmReplacement() {
    if (locked.value) return;
    const current = session.value,
      target = draftTarget.value,
      preview = replacementPreview.value;
    const draft = current?.drafts.find(
      (item) => item.draftId === current.activeDraftId
    );
    if (
      !current ||
      !preview ||
      !target ||
      !draft ||
      preview.sessionId !== current.sessionId ||
      preview.draftId !== draft.draftId ||
      preview.version !== draft.version
    )
      return uiMessage.warning(t("targetStale"));
    const content = replaceDraftTarget(draft, target, preview.after);
    if (content === null) return uiMessage.warning(t("targetStale"));
    const update = adoptAssistantDraft(current, content, preview.turnId);
    if (
      update &&
      (await commitDraft(update)) &&
      preview === replacementPreview.value
    )
      clearDraftTarget();
  }
  function cancelReplacement() {
    if (!locked.value) {
      sequence++;
      replacementPreview.value = undefined;
    }
  }
  async function copyDraft() {
    const draft = session.value?.drafts.find(
      (item) => item.draftId === session.value?.activeDraftId
    );
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(draft.content);
      uiMessage.success(t("copied"));
    } catch {
      uiMessage.warning(t("copyFailed"));
    }
  }
  return {
    editBuffers,
    draftTarget,
    replacementPreview,
    adoptDraft,
    saveDraft,
    selectDraft,
    setDraftTarget,
    clearDraftTarget,
    previewReplacement,
    confirmReplacement,
    cancelReplacement,
    copyDraft
  };
}
