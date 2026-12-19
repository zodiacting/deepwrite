import { computed, onScopeDispose, ref, watch } from "vue";
import {
  readAdaptationCheckpoint,
  type AdaptationGuideBook
} from "@maomaoxiezuo/contracts/renderer";
import type { AgentConversationController } from "../../composables/useAgentConversation";
import { scriptAdaptationGuideState } from "../../utils/scriptAdaptationGuide";
import { adaptationCoverage } from "./adaptationCoverage";
import { checkScreenplay } from "./screenplayCheck";
import { adaptationGuideT as t } from "./labels";

class BatchPause extends Error {}
type Book = AdaptationGuideBook;
type Ports = {
  book: Book;
  controller: AgentConversationController;
  eligible: boolean;
  dirty: boolean;
  sourceAvailable: boolean;
  readSaved: (book: Book, id: string) => Promise<string>;
  refresh: () => Promise<unknown>;
  source: (id: string) => Promise<{ version: string; total: number }>;
};
function episodeStamps(book: Book) {
  return book.draft.sections.map((s) =>
    JSON.stringify([
      s.id,
      s.title,
      s.body.contentStamp,
      s.characterState.contentStamp
    ])
  );
}

/** A run may pause for approval. Only this run's accepted edits can unlock the next turn. */
function settle(
  controller: AgentConversationController,
  runId: string,
  bookId: string,
  signal: AbortSignal
) {
  return new Promise<boolean>((resolve) => {
    function finish(ok: boolean) {
      unwatch();
      signal.removeEventListener("abort", abort);
      resolve(ok);
    }
    const abort = () => finish(false);
    const status = () => {
      const message = controller.messages.value.at(-1);
      if (
        signal.aborted ||
        !message ||
        message.role !== "assistant" ||
        message.runId !== runId ||
        message.status === "error" ||
        message.status === "stopped"
      )
        return "stop";
      const proposals = message.editProposals ?? [];
      if (
        proposals.some(
          (p) =>
            p.workspaceId !== bookId ||
            p.runId !== runId ||
            ["rejected", "error", "conflict"].includes(p.status)
        )
      )
        return "stop";
      if (
        controller.isBusy.value ||
        controller.hasPendingEditReview.value ||
        controller.writeApprovalItems.value?.length
      )
        return "wait";
      return message.status === "completed" &&
        proposals.length &&
        proposals.every((p) => p.status === "accepted")
        ? "saved"
        : "stop";
    };
    const check = () => {
      const result = status();
      if (result !== "wait") finish(result === "saved");
    };
    const unwatch = watch(status, check);
    signal.addEventListener("abort", abort, { once: true });
    check();
  });
}

export function useAdaptationBatch(ports: Ports) {
  const running = ref(false),
    episode = ref(0),
    end = ref(0),
    status = ref("");
  let active: AbortController | undefined;
  const identity = () => {
    const c = ports.controller;
    return JSON.stringify([
      ports.book.id,
      ports.book.adaptationSource?.bookId,
      c.sessionId.value,
      c.selectedModelId.value,
      c.approvalMode.value
    ]);
  };
  const safe = () => {
    const c = ports.controller;
    return (
      !ports.dirty &&
      ports.sourceAvailable &&
      !c.draft.value.trim() &&
      !c.followUps.items.value.length &&
      !c.pendingUserInput.value &&
      !c.conversationError.value &&
      !c.writeApprovalSubmitFailed.value &&
      c.configuredModels.value.some((m) => m.id === c.selectedModelId.value)
    );
  };
  const canStart = computed(
    () =>
      !running.value &&
      ports.eligible &&
      safe() &&
      ports.controller.followUps.canSendNow.value
  );
  function stop(reason = t("batchStopped")) {
    active?.abort();
    active = undefined;
    running.value = false;
    status.value = reason;
  }
  watch(
    () =>
      running.value ? ([identity(), ports.controller, safe()] as const) : null,
    (next, prior) => {
      if (
        next &&
        prior &&
        (next[0] !== prior[0] || next[1] !== prior[1] || !next[2])
      )
        stop();
    },
    { flush: "sync" }
  );
  onScopeDispose(() => stop());

  async function start(count: number) {
    if (!canStart.value || !Number.isInteger(count) || count < 1 || count > 5)
      return;
    const batch = new AbortController();
    active = batch;
    running.value = true;
    status.value = "";
    const controller = ports.controller;
    const initial = identity();
    const valid = () =>
      active === batch &&
      controller === ports.controller &&
      initial === identity() &&
      safe();
    const saved = ports.book.draft.sections.filter(
      (s) => s.body.contentBytes
    ).length;
    end.value = saved + count;
    let checkpoint = "",
      version = "";
    async function verify(book: Book, n: number, initialCheck = false) {
      const [progress, outline, source] = await Promise.all([
        ports.readSaved(book, "adaptation_progress"),
        ports.readSaved(book, "outline"),
        ports.source(book.adaptationSource!.bookId)
      ]);
      const record = readAdaptationCheckpoint(progress);
      const state = scriptAdaptationGuideState(book, record);
      const coverage = adaptationCoverage(
        outline,
        source.total,
        source.version
      );
      if (
        !source.total ||
        coverage.status !== "current" ||
        coverage.gaps.length ||
        coverage.overlaps ||
        coverage.invalid ||
        (version && source.version !== version)
      )
        throw new BatchPause(t("batchMap"));
      if (
        !state.prepared ||
        !state.planConfirmed ||
        !state.trialConfirmed ||
        state.trialCount !== 3 ||
        state.missingStates ||
        state.saved.length !== n ||
        (checkpoint && checkpoint !== JSON.stringify(record)) ||
        book.draft.sections.slice(0, n).some((s) => !s.body.contentBytes)
      )
        throw new BatchPause(t("batchEvidence"));
      version = source.version;
      checkpoint = JSON.stringify(record);
      // Verify the actual pages, including trial evidence at the first handoff.
      const indices = initialCheck ? [...new Set([1, 2, 3, n])] : [n];
      for (const i of indices) {
        if (!valid()) return;
        const section = book.draft.sections[i - 1]!;
        const [body, stateText] = await Promise.all([
          ports.readSaved(book, section.body.id),
          ports.readSaved(book, section.characterState.id)
        ]);
        const report = checkScreenplay(body);
        if (
          report.episode !== i ||
          !report.scenes ||
          !stateText.trim() ||
          (!initialCheck &&
            (report.warnings.length ||
              report.format !== (record.production?.format ?? "classic")))
        )
          throw new BatchPause(t("batchPages", { episode: i }));
      }
    }
    try {
      episode.value = saved + 1;
      await verify(ports.book, saved, true);
      for (let n = saved + 1; n <= end.value && valid(); n++) {
        episode.value = n;
        const before = episodeStamps(ports.book);
        const revision = ports.book.projectRevision;
        const runId = await controller.followUps.dispatchIfIdle(
          t("batchPrompt", { episode: n }),
          () =>
            valid() && ports.book.projectRevision === revision && ports.eligible
        );
        if (
          !runId ||
          !valid() ||
          !(await settle(controller, runId, ports.book.id, batch.signal))
        )
          throw new BatchPause(t("batchStopped"));
        if (!valid()) return;
        const reply = controller.messages.value.at(-1)!;
        await ports.refresh();
        if (!valid()) return;
        const after = episodeStamps(ports.book);
        if (
          after.length !== Math.max(before.length, n) ||
          before.some((stamp, i) => i !== n - 1 && stamp !== after[i]) ||
          ports.book.projectRevision === revision
        )
          throw new BatchPause(t("batchEvidence"));
        await verify(ports.book, n);
        if (!valid()) return;
        if (
          reply.runId !== runId ||
          controller.messages.value.at(-1)?.runId !== runId ||
          !reply.content.trimEnd().endsWith(`【${n}·OK】`)
        )
          throw new BatchPause(t("batchPause"));
      }
      if (valid()) stop(t("batchDone", { episode: end.value }));
    } catch (error) {
      if (active === batch)
        stop(error instanceof BatchPause ? error.message : t("readFailed"));
    }
  }
  return { status, episode, end, canStart, running, start, stop };
}
