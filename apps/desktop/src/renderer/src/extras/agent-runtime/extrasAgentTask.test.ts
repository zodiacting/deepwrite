import { expect, it, vi } from "vitest";
import type { ExtrasAgentTaskApi } from "./extrasAgentTask";
import { startExtrasAgentTask } from "./extrasAgentTask";

it("keeps the backend reason when a task start is rejected", async () => {
  const api = {
    extrasAgents: {
      run: vi.fn().mockRejectedValue({
        code: "extras_agent.run_failed",
        message: "当前模型上下文不足以覆盖本单元全部章节。"
      })
    },
    session: { abort: vi.fn() }
  } as unknown as ExtrasAgentTaskApi;

  const handle = startExtrasAgentTask(api, {
    modelId: "model_test",
    thinkingLevel: "off",
    task: {
      agentId: "long-book-transformation",
      profileId: "transformation-general",
      input: { jobId: "tbjob_test", unitId: "diagnose:1" }
    }
  });

  await expect(handle.outcome).rejects.toThrow(
    "启动分析失败。原因：当前模型上下文不足以覆盖本单元全部章节。"
  );
});
