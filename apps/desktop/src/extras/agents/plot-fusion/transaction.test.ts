import { it, expect, vi, afterEach } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  CommandEnvelopeSchema,
  createEnvelope,
  SystemEventEnvelopeSchema,
  type CommandEnvelope,
  type CommandResult,
  type SystemEventEnvelope,
  type ExtrasAgentRunSpec
} from "@maomaoxiezuo/contracts";
import { acquireConversationOperation } from "../../../main/ipc/conversation-operation-guard";
import { releaseDrainedAgentRun } from "../../../main/ipc/agent-run-drain";
import {
  createExtrasAgentService,
  type ExtrasAgentCommandContext
} from "../index";
import { awaitFusionAcceptance, dispatchFusionEvent } from "./transaction";
import { PlotFusionSessionStore } from "./session-store";
import { blockFor } from "./block-identity";

let root: string;
afterEach(async () => {
  vi.restoreAllMocks();
  if (root) await rm(root, { recursive: true, force: true });
});
const runtime = { mode: "local-faux", provider: "fixture", model: "fiction" };
let sessionId = "pf_demo";
const runId = "run_one",
  correlationId = "request";
const identity = { sessionId, runId, runtime, messageId: "reply" };
const context = { sessionId, runId, correlationId };
const text = "原文材料";
const block = blockFor(
  {
    kind: "paste",
    pasteId: "mine",
    text,
    title: "书名",
    chapterLabel: "第一章"
  },
  "书名",
  "梗概",
  text
);
const { blockId } = block;
function event(type: string, payload: object) {
  return SystemEventEnvelopeSchema.parse(
    createEnvelope(type, payload, { id: "evt", context })
  );
}
function usage(id: string) {
  return event("agent.usage_observed", {
    ...identity,
    observationId: id,
    turnId: "turn",
    observedAt: new Date().toISOString(),
    attempt: 1,
    status: "completed",
    hadToolCall: true,
    usage: {
      inputTokens: 3,
      outputTokens: 6,
      cacheReadTokens: 11,
      cacheWriteTokens: 20,
      totalTokens: 40
    }
  });
}
const completed = (content = "  完成答复。\n", stopReason = "stop") =>
  event("agent.message_completed", {
    ...identity,
    content,
    stopReason,
    role: "assistant"
  });
const failed = () =>
  event("agent.error", {
    sessionId,
    runId,
    runtime,
    code: "failed",
    message: "模拟失败"
  });
async function fixture(earlyCompletion = false) {
  root = await mkdtemp(join(tmpdir(), "pf-transaction-"));
  const service = createExtrasAgentService(root);
  const store = new PlotFusionSessionStore(root);
  sessionId = (await store.createSession()).sessionId;
  identity.sessionId = sessionId;
  context.sessionId = sessionId;
  const delivered: string[] = [];
  const receipts: string[] = [];
  let spec: ExtrasAgentRunSpec | undefined;
  const emit = (e: SystemEventEnvelope) =>
    dispatchFusionEvent(deps.activeRuns, e, (ev) => {
      delivered.push(ev.type);
      if (ev.type === "agent.message_completed")
        receipts.push(
          readFileSync(
            join(
              root,
              "plot-fusion",
              "accounts",
              "local",
              "sessions",
              sessionId + ".json"
            ),
            "utf8"
          )
        );
      if (ev.type === "agent.run_drained")
        releaseDrainedAgentRun(
          deps.activeRuns,
          deps.pendingUsageContexts,
          ev,
          () => {}
        );
    });
  const unused = async (): Promise<never> => {
    throw new Error("unexpected access");
  };
  const requestAgent = vi.fn(
    async (cmd: CommandEnvelope): Promise<CommandResult> => {
      if (cmd.type !== "agent.extras_run")
        throw new Error("unexpected command");
      spec = cmd.payload;
      emit(usage("early"));
      if (earlyCompletion) {
        emit(completed("提前完成"));
        emit(
          event("agent.run_drained", {
            sessionId,
            runId,
            promptRequestId: cmd.id
          })
        );
        expect(delivered).toEqual([]);
        expect((await store.getSession(sessionId)).turns).toEqual([]);
      }
      return {
        status: "accepted",
        requestId: cmd.id,
        payload: {
          sessionId,
          runId,
          runtime,
          acceptedAt: new Date().toISOString()
        }
      };
    }
  );
  const deps: ExtrasAgentCommandContext = {
    dialog: { showOpenDialog: unused },
    getMainWindow: () => {
      throw new Error("unused");
    },
    getWorkspaceDirectory: async () => null,
    core: unused,
    evaluationMode: true,
    requestAgent,
    resolveModel: async () => undefined,
    activeRuns: new Map(),
    pendingUsageContexts: new Map(),
    terminalRuns: new Set(),
    acquireConversation: (id, owner) =>
      acquireConversationOperation(deps.activeRuns, id, "prompt", owner),
    resolveContextCompaction: async () => ({
      contextCompactionSettings: { enabled: true, budgetTokens: 32000 }
    }),
    chatSources: {
      core: unused,
      listModels: unused,
      queryUsage: unused,
      appVersion: () => ""
    }
  };
  const run = () =>
    service.handle(
      deps,
      CommandEnvelopeSchema.parse(
        createEnvelope(
          "extrasAgent.run",
          {
            sessionId,
            task: {
              agentId: "plot-fusion",
              profileId: "default",
              input: {
                sessionId,
                blocks: { [blockId]: block },
                tree: [
                  {
                    nodeId: "node",
                    blockId,
                    order: 0,
                    parentId: null,
                    relation: "sequence",
                    enabled: true,
                    styleAnchor: false,
                    rawTextOverride: "inherit",
                    instruction: ""
                  }
                ]
              }
            },
            conversation: { message: "试写" }
          },
          { id: correlationId, context: { correlationId, sessionId } }
        )
      )
    );
  expect(await run()).toMatchObject({ status: "accepted" });
  const active = deps.activeRuns.get(runId)!;
  const drain = () =>
    emit(
      event("agent.run_drained", {
        sessionId,
        runId,
        promptRequestId: active.promptRequestId
      })
    );
  const invoke = (name: string, payload: object = { sessionId }) =>
    service.handle(
      deps,
      CommandEnvelopeSchema.parse(
        createEnvelope(`plotFusion.${name}`, payload, { id: "cmd" })
      )
    );
  return {
    active,
    deliver: emit,
    drain,
    store,
    delivered,
    receipts,
    run,
    deps,
    invoke,
    spec: () => spec!
  };
}
it("registers both API and run; commits once before notification and holds drainage until disk visibility", async () => {
  const f = await fixture();
  expect(f.spec().task.agentId).toBe("plot-fusion");
  expect(JSON.stringify(f.spec())).not.toContain(text);
  expect(await f.invoke("deleteSession")).toMatchObject({ status: "rejected" });
  expect(await f.invoke("rebuildContext")).toMatchObject({
    status: "rejected"
  });
  f.deliver(usage("early"));
  f.deliver(usage("last"));
  f.deliver(completed());
  f.deliver(completed("不能重复保存"));
  f.drain();
  expect(f.receipts).toHaveLength(0);
  expect(f.deps.activeRuns.size).toBe(1);
  await f.active.plotFusion!.committing;
  expect(f.receipts).toHaveLength(1);
  expect(JSON.parse(f.receipts[0]!).turns).toMatchObject([
    {
      assistantContent: "  完成答复。\n",
      usage: {
        inputTokens: 6,
        outputTokens: 12,
        cacheReadTokens: 22,
        cacheWriteTokens: 40,
        requests: 2
      }
    }
  ]);
  expect(f.delivered.slice(-2)).toEqual([
    "agent.message_completed",
    "agent.run_drained"
  ]);
  expect(f.deps.activeRuns.size).toBe(0);
  expect(await f.invoke("getSession")).toMatchObject({
    status: "accepted",
    payload: { turns: [{ runId }] }
  });
  expect(
    await f.invoke("rebuildContext", { sessionId, draftSummary: "定稿" })
  ).toMatchObject({
    status: "accepted",
    payload: {
      contextGeneration: 1,
      corpusRootHash: null,
      turns: [{ runId, contextGeneration: 0 }]
    }
  });
  expect(await f.run()).toMatchObject({ status: "accepted" });
  expect(f.spec().conversation?.historyMode).toBe("replace");
  expect(f.spec().task.input).toMatchObject({
    historyMode: "replace",
    contextGeneration: 1,
    wireHistory: []
  });
});
it.each(["abort", "error", "empty", "disk"])(
  "discards pending state after %s and retries the original corpus",
  async (cause) => {
    const f = await fixture();
    const spec = f.spec();
    if (cause === "disk")
      vi.spyOn(
        PlotFusionSessionStore.prototype,
        "commitTurn"
      ).mockRejectedValueOnce(new Error("磁盘已满"));
    f.deliver(
      cause === "error"
        ? failed()
        : cause === "empty"
          ? completed("  ")
          : cause === "abort"
            ? completed("部分内容", "aborted")
            : completed()
    );
    f.drain();
    await f.active.plotFusion!.committing;
    if (cause === "disk")
      expect(f.delivered.slice(-2)).toEqual([
        "agent.error",
        "agent.run_drained"
      ]);
    expect(await f.store.getSession(sessionId)).toMatchObject({
      turns: [],
      corpusRootHash: null,
      treeVersion: 0
    });
    expect(await f.run()).toMatchObject({ status: "accepted" });
    expect(f.spec().task.input).toEqual(spec.task.input);
  }
);
it("does not announce an early completion without a matching acceptance", () => {
  const runs = new Map();
  const finish = awaitFusionAcceptance(runs, sessionId, correlationId);
  const notify = vi.fn();
  dispatchFusionEvent(runs, usage("before"), notify);
  dispatchFusionEvent(runs, completed(), notify);
  const drained = event("agent.run_drained", {
    sessionId,
    runId,
    promptRequestId: "request"
  });
  dispatchFusionEvent(runs, drained, notify);
  expect(notify).not.toHaveBeenCalled();
  finish();
  expect(notify).toHaveBeenCalledExactlyOnceWith(drained);
});

it("replays a pre-acceptance usage, completion and drain only after binding the pending turn", async () => {
  const f = await fixture(true);
  await f.active.plotFusion!.committing;
  expect(f.delivered).toEqual([
    "agent.usage_observed",
    "agent.message_completed",
    "agent.run_drained"
  ]);
  expect(f.receipts).toHaveLength(1);
  expect(JSON.parse(f.receipts[0]!).turns).toMatchObject([
    {
      assistantContent: "提前完成",
      usage: { requests: 1, cacheReadTokens: 11 }
    }
  ]);
  expect(f.deps.activeRuns.size).toBe(0);
});
