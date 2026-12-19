import { it, expect, vi } from "vitest";
import { backgroundDecomposition } from "../apps/desktop/scripts/web/decomposition.mjs";
import {
  decompositionEngineFixture,
  model
} from "../apps/desktop/src/renderer/src/extras/long-book-decomposition/engine.test-support.ts";
import { runEvent } from "../apps/desktop/src/renderer/src/extras/agent-runtime/extrasAgent.test-support.ts";

it("关闭拆解页面后后台继续并在名册确认停下，再次进入不重复派发", async () => {
  const f = decompositionEngineFixture();
  const server = backgroundDecomposition({
    ...f.api,
    models: { list: async () => ({ models: [model] }) }
  });
  const jobId = f.stored().id;
  const command = (action) => server.command({ jobId, action });
  const { promise, resolve } = Promise.withResolvers();
  f.extras.run.mockImplementation(async (request) => {
    const job = f.stored();
    job.status = "running";
    job.activeAttemptId = "attempt_ui";
    job.units["chunk:1"].attemptId = "attempt_ui";
    resolve(request);
    return {
      sessionId: request.sessionId,
      runId: `${request.sessionId}-run`,
      acceptedAt: job.createdAt,
      runtime: { provider: "test", model: "test", mode: "local-faux" }
    };
  });
  const proxy = { ...f.api.longBookDecomposition, background: server.command };
  const previous = f.api.longBookDecomposition;
  f.api.longBookDecomposition = proxy;
  const observe = f.engine.run();
  const request = await promise;
  await vi.waitFor(() => expect(f.getJob).toHaveBeenCalledTimes(3));
  f.engine.dispose();
  await observe;
  f.api.longBookDecomposition = previous;
  expect(server.busy()).toBe(true);
  expect((await command("start")).running).toBe(true);
  await expect(
    server.command({ jobId: "another", action: "start" })
  ).rejects.toThrow(/已有拆解/);
  expect(f.api.session.abort).not.toHaveBeenCalled();
  server.handle(
    runEvent("agent.message_completed", request, {
      content: "已保存",
      stopReason: "stop"
    })
  );
  await vi.waitFor(() => expect(server.busy()).toBe(false));
  expect(f.stored().phase).toBe("registry_review");
  expect((await command("start")).running).toBe(false);
  expect(f.extras.run).toHaveBeenCalledTimes(1);
  await server.close();
}, 8000);

it("切后台只保存检查点，显式退出才中止会话", async () => {
  const { flushConversationsBeforeClose } =
    await import("../apps/desktop/src/renderer/src/stores/conversationClose.ts");
  const controller = {
    messages: { value: [] },
    draft: { value: "" },
    isBusy: { value: true },
    holdPersistenceEmits: vi.fn(),
    releasePersistenceEmits: vi.fn(),
    stopGeneration: vi.fn(),
    capturePersistenceSnapshot: vi.fn()
  };
  const sessions = new Map([["session", controller]]);
  const capture = vi.fn(),
    flush = vi.fn();
  await flushConversationsBeforeClose(sessions, capture, flush, "checkpoint");
  expect(capture).toHaveBeenCalledTimes(1);
  expect(flush).toHaveBeenCalledTimes(1);
  expect(controller.stopGeneration).not.toHaveBeenCalled();
  expect(controller.releasePersistenceEmits).toHaveBeenCalledTimes(1);
  await flushConversationsBeforeClose(sessions, capture, flush);
  expect(controller.stopGeneration).toHaveBeenCalledTimes(1);
  expect(flush).toHaveBeenCalledTimes(3);
});

it("改编按单元推进，观察端离开后仍在计划审阅停止，重复打开不代为通过", async () => {
  const { backgroundTransformation } =
    await import("../apps/desktop/scripts/web/transformation.mjs");
  const { createTransformationRun } =
    await import("../apps/desktop/src/renderer/src/extras/long-book-transformation/run.ts");
  const job = {
    id: "adapt-1",
    revision: 1,
    modelId: "model",
    profileId: "profile",
    phase: "planning",
    nextUnitId: "plan",
    units: [{ id: "plan", status: "pending" }]
  };
  const { promise, resolve } = Promise.withResolvers();
  const run = vi.fn(async (request) => {
    resolve(request);
    return { sessionId: request.sessionId, runId: `${request.sessionId}-run` };
  });
  const service = {
    longBookTransformation: {
      get: async () => structuredClone(job),
      control: vi.fn()
    },
    extrasAgents: { run },
    session: { abort: vi.fn() }
  };
  const background = backgroundTransformation(service);
  const client = {
    ...service,
    longBookTransformation: {
      ...service.longBookTransformation,
      background: background.command
    }
  };
  const tab = createTransformationRun({
    api: () => client,
    current: () => job,
    update: () => {}
  });
  const waiting = tab.start();
  const request = await promise;
  tab.dispose();
  await waiting;
  expect(background.busy()).toBe(true);
  expect(service.session.abort).not.toHaveBeenCalled();
  expect(service.longBookTransformation.control).not.toHaveBeenCalled();
  job.phase = "plan_review";
  job.revision++;
  job.units[0].status = "done";
  background.handle(
    runEvent("agent.message_completed", request, {
      content: "已保存",
      stopReason: "stop"
    })
  );
  await vi.waitFor(() => expect(background.busy()).toBe(false));
  expect(
    (await background.command({ jobId: job.id, action: "start" })).running
  ).toBe(false);
  expect(run).toHaveBeenCalledTimes(1);
  expect(service.longBookTransformation.control).not.toHaveBeenCalled();
});

it("多预设分析关页后完成两轮，重启后打开结果不重复请求", async () => {
  const { mkdtemp, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { backgroundAnalysis } =
    await import("../apps/desktop/scripts/web/analysis.mjs");
  const { useLongBookAnalysis } =
    await import("../apps/desktop/src/renderer/src/extras/long-book-analysis/useLongBookAnalysis.ts");
  const { createExtrasAgentsFake, outputEvent } =
    await import("../apps/desktop/src/renderer/src/extras/agent-runtime/extrasAgent.test-support.ts");
  const preset = (id) => ({
    id,
    name: id,
    description: "分析",
    systemPrompt: "请分析",
    output: { domain: "material", kind: "plot", stageId: "pacing" }
  });
  const fake = createExtrasAgentsFake({
    "long-book-analysis": [preset("plot"), preset("cast")]
  });
  const source = {
    id: "source",
    revision: 2,
    name: "原著",
    chapters: [
      { id: "c1", order: 1, title: "第一章", text: "雨中来客。", charCount: 5 }
    ],
    diagnostics: []
  };
  const api = {
    models: { list: async () => ({ models: [model] }) },
    longBookAnalysis: { sources: { load: async () => source } },
    extrasAgents: fake.extrasAgents,
    session: { abort: vi.fn() }
  };
  const dir = await mkdtemp(join(tmpdir(), "mm-analysis-"));
  let server = backgroundAnalysis(api, dir);
  const client = () =>
    useLongBookAnalysis({
      api: () => ({
        ...api,
        longBookAnalysis: {
          ...api.longBookAnalysis,
          background: server.command
        }
      })
    });
  try {
    const tab = client();
    tab.setConfiguredModels([model]);
    await tab.loadPresets();
    await tab.loadSavedSource("source");
    const spec = {
      presetIds: ["plot", "cast"],
      startOrder: 1,
      endOrder: 1,
      modelId: model.id
    };
    await tab.start(spec);
    await vi.waitFor(() => expect(fake.run).toHaveBeenCalledTimes(2));
    await expect(
      server.mutateSource("source", async () => true)
    ).rejects.toThrow(/分析尚未结束/);
    tab.dispose();
    expect(api.session.abort).not.toHaveBeenCalled();
    for (let i = 0; i < 4; i++) {
      await vi.waitFor(() =>
        expect(fake.run.mock.calls.length).toBeGreaterThan(i)
      );
      const [req] = fake.run.mock.calls[i];
      const unitId = req.task.input.unitId;
      server.handle(
        outputEvent(
          req,
          i < 2
            ? { kind: "book-analysis-note", unitId, note: { text: "笔记" } }
            : {
                kind: "book-analysis-result",
                unitId,
                result: {
                  name: req.task.profileId,
                  content: "# 拆解",
                  description: "分析"
                }
              }
        )
      );
      server.handle(
        runEvent("agent.message_completed", req, { content: "完成" })
      );
    }
    await vi.waitFor(() => expect(server.busy()).toBe(false));
    await server.close();
    server = backgroundAnalysis(api, dir);
    const reopened = client();
    await reopened.loadPresets();
    expect(
      reopened.batch.results.value.map((entry) => entry.result.name)
    ).toEqual(["plot", "cast"]);
    expect(fake.run).toHaveBeenCalledTimes(4);
    reopened.dispose();
    expect(
      JSON.stringify(await server.command({ action: "status" }))
    ).not.toContain("systemPrompt");
    await expect(
      server.mutateSource("source", async () => {
        throw new Error("旧版本");
      })
    ).rejects.toThrow("旧版本");
    expect(await server.command({ action: "status" })).not.toBeNull();
    await server.mutateSource("source", async () => true);
    expect(await server.command({ action: "status" })).toBeNull();
  } finally {
    await server.close();
    await rm(dir, { recursive: true, force: true });
  }
});
