import {
  createDefaultCreativePlotStages,
  createDefaultGeneralSettings
} from "@maomaoxiezuo/contracts";
import type { ExternalWindowRequest } from "@maomaoxiezuo/contracts";
import { describe, expect, it, vi } from "vitest";
import { testAppState } from "./external-control.test-support";
import { callExternalControlTool } from "./tool-routes";
import { createWindowRequests } from "./window-requests";

const RUN = {
  runId: "run-1",
  status: "running",
  reply: "",
  changes: []
};

function call(
  tool: string,
  args: Record<string, unknown>,
  overrides: Parameters<typeof testAppState>[0] = {}
) {
  return callExternalControlTool(testAppState(overrides), tool, args);
}

describe("run tools", () => {
  it("needs exactly one target", async () => {
    await expect(call("run_agent", { message: "写" })).rejects.toMatchObject({
      code: "external.invalid_input"
    });
    await expect(
      call("open_in_app", { workId: "a", libraryId: "b" })
    ).rejects.toMatchObject({ code: "external.invalid_input" });
  });

  it("preserves manual approval and allows cross-stage approval to stay disabled", async () => {
    const settings = {
      ...createDefaultGeneralSettings(),
      permissionMode: "request-approval" as const,
      autoApproveCrossStageOperations: false
    };
    const windowRequest = vi.fn(async (_request: ExternalWindowRequest) => ({
      ...RUN,
      status: "waiting_for_user"
    }));
    const core = vi.fn(async (command: { id: string }) => ({
      status: "accepted" as const,
      requestId: command.id,
      payload: {
        schemaVersion: 1,
        revision: 0,
        creativePlotStages: createDefaultCreativePlotStages(),
        books: [],
        materials: [
          {
            id: "library-1",
            title: "参考资料",
            materialType: "short",
            materialKind: "character",
            parentGenre: "",
            subGenre: "",
            overview: "",
            overviewContentBytes: 0,
            overviewContentStamp: "manifest-v1:0:2026-11-01T00:00:00.000Z",
            entries: [],
            createdAt: "2026-11-01T00:00:00.000Z",
            updatedAt: "2026-11-01T00:00:00.000Z"
          }
        ],
        skills: [],
        materialGroups: [],
        skillGroups: [],
        updatedAt: "2026-11-01T00:00:00.000Z"
      }
    }));
    await expect(
      call(
        "run_agent",
        { libraryId: "library-1", message: "审阅" },
        { core, windowRequest, generalSettings: () => settings }
      )
    ).resolves.toMatchObject({ status: "waiting_for_user" });
    expect(settings.permissionMode).toBe("request-approval");
    expect(settings.autoApproveCrossStageOperations).toBe(false);
  });

  it("will not start a second run", async () => {
    await expect(
      call(
        "run_agent",
        { workId: "longbook_1", message: "写" },
        { activeRunCount: () => 1 }
      )
    ).rejects.toMatchObject({ code: "external.busy" });
  });

  it("waits for the window", async () => {
    await expect(
      call(
        "run_agent",
        { workId: "longbook_1", message: "写" },
        { rendererReady: () => false }
      )
    ).rejects.toMatchObject({ code: "external.not_ready" });
  });

  it("passes run calls to the window and checks what comes back", async () => {
    const windowRequest = vi.fn(async (_request: ExternalWindowRequest) => RUN);
    await expect(
      call("get_agent_run", { runId: "run-1" }, { windowRequest })
    ).resolves.toEqual(RUN);
    await call(
      "answer_agent_question",
      { runId: "run-1", answers: [{ id: "q1", text: "林舟" }] },
      { windowRequest }
    );
    await call("stop_agent_run", { runId: "run-1" }, { windowRequest });
    expect(windowRequest.mock.calls.map(([request]) => request.action)).toEqual(
      ["run_status", "answer_run", "stop_run"]
    );
    await expect(
      call(
        "get_agent_run",
        { runId: "run-1" },
        {
          windowRequest: () => Promise.resolve({ ...RUN, secret: "leak" })
        }
      )
    ).rejects.toThrow();
  });
});

describe("window requests", () => {
  const OPEN: ExternalWindowRequest = { action: "run_status", runId: "run-1" };

  it("matches a reply to its request", async () => {
    const sent: string[] = [];
    const requests = createWindowRequests({ send: (id) => sent.push(id) });
    const pending = requests.request(OPEN);
    requests.resolve({
      requestId: sent[0] ?? "",
      ok: true,
      result: { done: true }
    });
    await expect(pending).resolves.toEqual({ done: true });
  });

  it("carries a window failure's code", async () => {
    const sent: string[] = [];
    const requests = createWindowRequests({ send: (id) => sent.push(id) });
    const pending = requests.request(OPEN);
    requests.resolve({
      requestId: sent[0] ?? "",
      ok: false,
      code: "external.busy",
      message: "忙"
    });
    await expect(pending).rejects.toMatchObject({ code: "external.busy" });
  });

  it("gives up on a window that never answers and ignores the late reply", async () => {
    const sent: string[] = [];
    const requests = createWindowRequests({
      send: (id) => sent.push(id),
      timeoutMs: 5
    });
    await expect(requests.request(OPEN)).rejects.toMatchObject({
      code: "external.not_ready"
    });
    expect(() =>
      requests.resolve({ requestId: sent[0] ?? "", ok: true, result: null })
    ).not.toThrow();
  });
});
