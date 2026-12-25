// @vitest-environment deepwrite-renderer
import { effectScope, ref } from "vue";
import { it, expect, vi, afterEach } from "vitest";
import {
  adaptationPlanEvidence,
  adaptationTrialEvidence,
  writeAdaptationCheckpoint,
  type AdaptationGuideBook
} from "@maomaoxiezuo/contracts/renderer";
import {
  guideBook,
  guideAt
} from "../../../../../../../packages/contracts/src/script-adaptation-progress.test-support";
import type { AgentConversationController } from "../../composables/useAgentConversation";
import { useAdaptationBatch } from "./useAdaptationBatch";
const scopes: ReturnType<typeof effectScope>[] = [];
afterEach(() => scopes.splice(0).forEach((s) => s.stop()));
function fixture(issue = "", initialSaved = 3) {
  const book = guideBook();
  function save(n: number) {
    if (!book.draft.sections[n - 1]) {
      const item = structuredClone(book.draft.sections[3]!);
      item.id = `section_${n}`;
      item.title = `第${n}集`;
      item.body.id = `${item.id}_body`;
      item.characterState.id = `${item.id}_state`;
      book.draft.sections.push(item);
    }
    const s =
      book.draft.sections[
        n -
          1 +
          Number(
            issue === "starter" && book.draft.sections[0]?.id === "episode-1"
          )
      ]!;
    for (const doc of [s.body, s.characterState]) {
      doc.contentBytes = 12;
      doc.contentStamp = `saved:${doc.id}`;
    }
    book.projectRevision = (book.projectRevision ?? 0) + 1;
  }
  const savedCount = issue === "one" ? 1 : initialSaved;
  for (let i = 1; i <= savedCount; i++) save(i);
  const progress = writeAdaptationCheckpoint("", {
    version: 1,
    production: { strategy: "commercial", mode: "motion", format: "studio" },
    plan: { at: guideAt, evidence: adaptationPlanEvidence(book) },
    readThrough: { at: guideAt, evidence: adaptationTrialEvidence(book) }
  });
  if (issue === "starter") {
    const starter = structuredClone(book.draft.sections[3]!);
    starter.id = "episode-1";
    starter.title = "第一集";
    starter.body.id = "starter_body";
    starter.characterState.id = "starter_state";
    book.draft.sections.unshift(starter);
  }
  let n = savedCount;
  const readSaved = vi.fn(async (_: AdaptationGuideBook, id: string) => {
    if (id === "adaptation_progress") return progress;
    if (id.endsWith("state"))
      return issue === "blank" && id === "section_4_state"
        ? "  "
        : "角色知道了车次。";
    const number = id.split("_")[1];
    if (issue === "blank" && number === "4") return "   ";
    if (issue === "format" && number === "4")
      return "这是没有集号和场次的空格式稿。";
    return `第${issue === "wrong" && number === "4" ? 6 : number}集\n场${number}-1 夜 内 车站\n人物：甲\n△甲抬头。\n甲：回来了？`;
  });
  const messages = ref<
    {
      role: string;
      runId: string;
      content: string;
      status: string;
      editProposals: { runId: string; workspaceId: string; status: string }[];
    }[]
  >([]);
  const reviewing = ref(false);
  const sourceAvailable = ref(true);
  const send = vi.fn(async (_content: string, guard: () => boolean) => {
    if (!guard()) return;
    n++;
    const runId = `run_${n}`;
    reviewing.value = issue === "wait";
    messages.value.push({
      role: "assistant",
      runId,
      content:
        issue === "finale" ? "全剧完" : issue === "out" ? "【超纲】" : "已保存",
      status: issue === "error" ? "error" : "completed",
      editProposals:
        issue === "noProposal"
          ? []
          : [
              {
                runId,
                workspaceId: book.id,
                status: reviewing.value
                  ? "pending"
                  : issue === "reject"
                    ? "rejected"
                    : "accepted"
              }
            ]
    });
    return runId;
  });
  const c = {
    sessionId: ref("session"),
    conversationRole: ref("drafting"),
    approvalMode: ref("request-approval"),
    draft: ref(""),
    pendingUserInput: ref(null),
    conversationError: ref(null),
    writeApprovalSubmitFailed: ref(false),
    configuredModels: ref([{ id: "m" }]),
    selectedModelId: ref("m"),
    followUps: { canSendNow: ref(true), items: ref([]), dispatchIfIdle: send },
    messages,
    isBusy: ref(false),
    hasPendingEditReview: reviewing,
    writeApprovalItems: ref(null)
  };
  const scope = effectScope();
  scopes.push(scope);
  const batch = scope.run(() =>
    useAdaptationBatch({
      book,
      controller: c as unknown as AgentConversationController,
      eligible: true,
      dirty: false,
      get sourceAvailable() {
        return sourceAvailable.value;
      },
      readSaved,
      refresh: async () => {
        if (issue !== "unsaved") save(n);
        if (issue === "extra") save(n + 1);
        if (issue === "earlier")
          book.draft.sections[1]!.body.contentStamp = "changed";
      }
    })
  )!;
  return { batch, c, messages, reviewing, sourceAvailable, book, send, scope };
}
it.each(["auto", "review", "planning"])(
  "does not send episodes into a %s conversation",
  async (role) => {
    const f = fixture();
    f.c.conversationRole.value = role;
    expect(f.batch.canStart.value).toBe(false);
    await f.batch.start(1);
    expect(f.send).not.toHaveBeenCalled();
  }
);
it("does not start when an adapted source is unavailable", async () => {
  const f = fixture();
  f.sourceAvailable.value = false;
  expect(f.batch.canStart.value).toBe(false);
  await f.batch.start(1);
  expect(f.send).not.toHaveBeenCalled();
});
it("stops after the current turn when its adapted source becomes unavailable", async () => {
  const f = fixture("wait");
  const completion = f.batch.start(2);
  await vi.waitFor(() => expect(f.send).toHaveBeenCalledOnce());
  f.sourceAvailable.value = false;
  await completion;
  expect(f.send).toHaveBeenCalledOnce();
  expect(f.batch.running.value).toBe(false);
});

it("sends only the requested turns, checking newly created pages and end states", async () => {
  const f = fixture();
  await f.batch.start(2);
  expect(f.send.mock.calls.map(([s]) => s.slice(0, 8))).toEqual([
    "本轮只写第4集。",
    "本轮只写第5集。"
  ]);
  expect(f.batch.running.value).toBe(false);
  expect(f.batch.status.value).toContain("已保存至第 5 集");
  expect(f.c.approvalMode.value).toBe("request-approval");
});
it("waits for real review before allowing a following turn", async () => {
  const f = fixture("wait");
  const completion = f.batch.start(2);
  for (const i of [1, 2]) {
    await vi.waitFor(() => expect(f.send).toHaveBeenCalledTimes(i));
    expect(f.batch.running.value).toBe(true);
    f.messages.value.at(-1)!.editProposals[0]!.status = "accepted";
    f.reviewing.value = false;
  }
  await completion;
  expect(f.batch.status.value).toContain("已保存至第 5 集");
});
it.each([
  "out",
  "finale",
  "format",
  "blank",
  "wrong",
  "noProposal",
  "reject",
  "error",
  "unsaved",
  "extra",
  "earlier"
])("never advances after %s", async (issue) => {
  const f = fixture(issue);
  await f.batch.start(3);
  expect(f.send).toHaveBeenCalledOnce();
  expect(f.batch.running.value).toBe(false);
});
it("continues from saved episodes without a coverage gate", async () => {
  const f = fixture("stale");
  await f.batch.start(1);
  expect(f.send).toHaveBeenCalledOnce();
  expect(f.send.mock.calls[0]?.[0]).toContain("本轮只写第4集。");
});
it("can start without a three-episode trial when an outline is present", async () => {
  const f = fixture("one");
  f.book.documents.find(({ id }) => id === "outline")!.contentBytes = 30;
  await f.batch.start(1);
  expect(f.send).toHaveBeenCalledOnce();
});
it.each(["stop", "switch", "draft", "dispose"])(
  "cancels a pending handoff on %s",
  async (issue) => {
    const f = fixture("wait");
    const completion = f.batch.start(2);
    await vi.waitFor(() => expect(f.send).toHaveBeenCalledTimes(1));
    if (issue === "stop") f.batch.stop();
    else if (issue === "switch") f.c.sessionId.value = "other";
    else if (issue === "dispose") f.scope.stop();
    else f.c.draft.value = "我先改";
    await completion;
    expect(f.batch.running.value).toBe(false);
    expect(f.send).toHaveBeenCalledOnce();
  }
);

it("accepts ten episodes without a source or OK markers and refuses eleven", async () => {
  const f = fixture();
  delete f.book.adaptationSource;
  await f.batch.start(11);
  expect(f.send).not.toHaveBeenCalled();
  await f.batch.start(10);
  expect(f.send).toHaveBeenCalledTimes(10);
  expect(f.batch.status.value).toContain("已保存至第 13 集");
});

it("continues a ten-episode hand-written run through repeated batches", async () => {
  const f = fixture("", 10);
  for (let batch = 0; batch < 6; batch++) await f.batch.start(10);
  const prompts = f.send.mock.calls.map(([prompt]) => prompt);
  expect(prompts).toHaveLength(60);
  expect(prompts[0]).toContain("本轮只写第11集。");
  expect(prompts.at(-1)).toContain("本轮只写第70集。");
  expect(f.batch.status.value).toContain("已保存至第 70 集");
});

it("continues after three saved episodes without filling a duplicate empty starter", async () => {
  const f = fixture("starter");
  const starter = structuredClone(f.book.draft.sections[0]);
  await f.batch.start(1);
  expect(f.send.mock.calls[0]?.[0]).toContain("本轮只写第4集");
  expect(f.batch.status.value).toContain("已保存至第 4 集");
  expect(f.book.draft.sections[0]).toEqual(starter);
});
