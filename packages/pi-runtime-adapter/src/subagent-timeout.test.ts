import { describe, expect, it } from "vitest";
import {
  DEFAULT_SUBAGENT_IDLE_TIMEOUT_MS,
  DEFAULT_SUBAGENT_TIMEOUT_MS,
  resolveSubagentIdleTimeoutMs,
  resolveSubagentTimeoutMs,
  subagentIdleTimeoutMessage,
  subagentTimeoutMessage
} from "./subagent-timeout";

describe("subagent timeout policy", () => {
  it("caps subagents at ten minutes total and three minutes idle per turn by default", () => {
    expect(DEFAULT_SUBAGENT_TIMEOUT_MS).toBe(600_000);
    expect(resolveSubagentTimeoutMs(undefined)).toBe(600_000);
    expect(subagentTimeoutMessage(DEFAULT_SUBAGENT_TIMEOUT_MS)).toContain(
      "600 秒硬截止时间"
    );
    expect(DEFAULT_SUBAGENT_IDLE_TIMEOUT_MS).toBe(180_000);
    expect(resolveSubagentIdleTimeoutMs(undefined)).toBe(180_000);
    expect(
      subagentIdleTimeoutMessage(DEFAULT_SUBAGENT_IDLE_TIMEOUT_MS)
    ).toContain("180 秒无响应");
  });

  it("keeps valid overrides and falls back for invalid values", () => {
    expect(resolveSubagentTimeoutMs(20)).toBe(20);
    expect(resolveSubagentTimeoutMs(0)).toBe(DEFAULT_SUBAGENT_TIMEOUT_MS);
    expect(resolveSubagentTimeoutMs(Number.NaN)).toBe(
      DEFAULT_SUBAGENT_TIMEOUT_MS
    );
    expect(resolveSubagentIdleTimeoutMs(15)).toBe(15);
    expect(resolveSubagentIdleTimeoutMs(0)).toBe(
      DEFAULT_SUBAGENT_IDLE_TIMEOUT_MS
    );
    expect(resolveSubagentIdleTimeoutMs(Number.NaN)).toBe(
      DEFAULT_SUBAGENT_IDLE_TIMEOUT_MS
    );
  });
});
