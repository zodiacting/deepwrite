import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";

it("rejects plot-fusion and plot-fusion-slice at the shared Web worker request boundary", async () => {
  const source = await readFile(new URL("../../scripts/web/worker.mjs", import.meta.url), "utf8");
  const start = source.indexOf("export function assertWebAgentAllowed(");
  const end = source.indexOf("\n}", start) + 2;
  expect(start).toBeGreaterThanOrEqual(0);
  const declaration = source.slice(start, end).replace("export function", "function");
  const guard = new Function(`${declaration}; return assertWebAgentAllowed;`)();
  for (const agentId of ["plot-fusion", "plot-fusion-slice"])
    expect(() => guard({ type: "extrasAgent.run", payload: { task: { agentId } } })).toThrow(/仅限桌面端/);
  for (const type of ["extrasAgentConfig.list", "extrasAgentConfig.save", "extrasAgentConfig.reset"])
    for (const agentId of ["plot-fusion", "plot-fusion-slice"])
      expect(() => guard({ type, payload: { agentId } })).toThrow(/仅限桌面端/);
  expect(() => guard({ type: "extrasAgent.run", payload: { agentId: "chat" } })).not.toThrow();
});
