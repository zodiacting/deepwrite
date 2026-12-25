import { computed, onScopeDispose, ref, watch } from "vue";
import {
  scriptEpisodeOffset,
  type AdaptationGuideBook
} from "@maomaoxiezuo/contracts/renderer";
import type { AgentConversationController } from "../../composables/useAgentConversation";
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
      ports.book.adaptationSource?.storyBlockPackId,
      ports.book.adaptationSource?.preparedPackRevision,
      c.sessionId.value,
      c.selectedModelId.value,
      c.approvalMode.value
    ]);
  };
  const safe = () => {
    const c = ports.controller;
    return (
      c.conversationRole.value === "drafting" &&
      !ports.dirty &&
      ports.sourceAvailable &&
      !(c.draft?.value ?? "").trim() &&
      !(c.followUps?.items.value.length ?? 0) &&
      !c.pendingUserInput.value &&
      !c.conversationError.value &&
      !(c.writeApprovalSubmitFailed?.value ?? false) &&
      (c.configuredModels?.value ?? []).some(
        (m) => m.id === c.selectedModelId.value
      )
    );
  };
  const canStart = computed(
    () =>
      !running.value &&
      ports.eligible &&
      safe() &&
      (ports.controller.followUps?.canSendNow.value ?? true)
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
    if (!canStart.value || !Number.isInteger(count) || count < 1 || count > 10)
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
    const offset = scriptEpisodeOffset(ports.book.draft.sections);
    const saved = ports.book.draft.sections.filter(
      (s) => s.body.contentBytes
    ).length;
    end.value = saved + count;
    async function verify(book: Book, n: number) {
      const section = book.draft.sections[offset + n - 1];
      if (!section?.body.contentBytes) throw new BatchPause(t("batchEvidence"));
      const body = await ports.readSaved(book, section.body.id);
      const report = checkScreenplay(body);
      if (
        !body.trim() ||
        report.episode !== n ||
        !report.scenes ||
        report.warnings.some(({ code }) =>
          ["episodeTitle", "sceneHeading", "noScene", "noAction"].includes(code)
        )
      )
        throw new BatchPause(t("batchPages", { episode: n }));
    }
    try {
      episode.value = saved + 1;
      if (
        end.value + offset > 500 ||
        ports.book.draft.sections
          .slice(offset, offset + saved)
          .some((s) => !s.body.contentBytes)
      )
        throw new BatchPause(t("batchEvidence"));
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
          scriptEpisodeOffset(ports.book.draft.sections) !== offset ||
          after.length !== Math.max(before.length, offset + n) ||
          before.some(
            (stamp, i) => i !== offset + n - 1 && stamp !== after[i]
          ) ||
          ports.book.projectRevision === revision
        )
          throw new BatchPause(t("batchEvidence"));
        await verify(ports.book, n);
        if (!valid()) return;
        if (
          reply.runId !== runId ||
          controller.messages.value.at(-1)?.runId !== runId ||
          /(?:【(?:超纲|已完结|完结)】|全剧[终完]|(?:剧本|故事|全剧)已完结|(?:已|明确)超纲|已超出(?:大纲|规划)|\[(?:OUT OF PLAN|FINISHED)\])(?:[。.!！\s]*)$/iu.test(
            reply.content
          )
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
