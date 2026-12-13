import { expect, it } from "vitest";
import {
  auditProseAiSignals,
  formatProseAiSignalsLine
} from "./prose-ai-signals";
import {
  formatProseGeometryReceipt,
  measureProseGeometry
} from "./prose-geometry";
import { applyWritingContextPolicy } from "./writing-context-policy";
import { planWorkspaceRun } from "./workspace-run-plan";
import { workspace, profile } from "./long-agent-tools.test-support";
import type { AgentRunInput } from "./runtime-types";

const paragraph =
  "院中风雪渐紧，少年站在檐下望着那封尚未拆开的信，想起师父临行前交代的几句话，终于伸手把封口揭开，仔细看了起来。";
const prose = Array.from({ length: 10 }, (_, i) => `${paragraph}${i}`).join(
  "\n\n"
);
it("retains shape diagnostics but never feeds them back in any mode", () => {
  const report = auditProseAiSignals(prose, "A");
  expect(
    report.hits.some((hit) => hit.standard === "S8" || hit.standard === "S9")
  ).toBe(true);
  expect(measureProseGeometry(prose)?.maxConsecutiveGe50Paragraphs).toBe(10);
  for (const mode of ["display", "gate", "fix"] as const) {
    for (const english of [false, true]) {
      const receipt = formatProseGeometryReceipt(prose, english, "A", mode)!;
      expect(receipt).not.toMatch(
        /S8|S9|≤20|≤40|连击|single.sentence|ALERT|PASS|需精修|超额|必改/
      );
    }
  }
  // Even a stale report with incorrectly promoted shape signals cannot leak.
  const stale = {
    ...report,
    hits: report.hits.map((hit) => ({ ...hit, needsEdit: true }))
  };
  expect(formatProseAiSignalsLine(stale, false, "fix")).not.toMatch(/S8|S9/);
});
it("cleans ten chapter receipts and checkpoints only in runtime copies", () => {
  const createdAt = "2026-12-10T00:00:00.000Z";
  const conversationHistory: NonNullable<AgentRunInput["conversationHistory"]> =
    Array.from({ length: 10 }, (_, i) => ({
      role: "assistant" as const,
      content: `第${i + 1}章事实：信已送到。\n【程序实测排版几何】单句段100%｜≤20字90%\n【AI句式告警】S8 长分句×19\n后续目标：当面核对。`,
      createdAt
    }));
  conversationHistory.push({
    role: "user",
    content: "【AI句式告警】这段用户原话要保留。",
    createdAt
  });
  const input: AgentRunInput = {
    sessionId: "feedback",
    runId: "restore",
    prompt: "续写正文",
    conversationRole: "drafting",
    longAgentProfile: profile("long"),
    workspaceContext: {
      longWorkspace: workspace("long", "draft", "chapter_one")
    },
    conversationHistory,
    conversationCheckpoint: {
      summary:
        "已确认事实：师父离开。\n[AI Prose Signal Warnings] S9\n【硬指标机检】ALERT",
      createdAt,
      tokensBefore: 1000,
      refs: { read: ["chapter:one"], proposed: [], skills: [], materials: [] }
    }
  };
  const before = structuredClone(input);
  const plan = planWorkspaceRun(input, { toolExecutionHooks: {} });
  const scoped = applyWritingContextPolicy(input);
  expect(input).toEqual(before);
  expect(plan.agentKey).toContain(
    ":context:drafting:channel:drafting:prose-feedback-v2"
  );
  expect(scoped.conversationHistory?.slice(0, 10)).toHaveLength(10);
  for (const message of scoped.conversationHistory!.slice(0, 10)) {
    expect(message.content).toContain("信已送到");
    expect(message.content).toContain("当面核对");
    expect(message.content).not.toMatch(/S8|S9|单句段|句式告警/);
  }
  expect(scoped.conversationHistory?.at(-1)).toEqual(
    conversationHistory.at(-1)
  );
  expect(scoped.conversationCheckpoint?.summary).toBe("已确认事实：师父离开。");
  expect(scoped.conversationCheckpoint?.refs).toEqual(
    input.conversationCheckpoint?.refs
  );
});
it("ten new receipts contain only counts and cannot accumulate length penalties", () => {
  const receipts = Array.from({ length: 10 }, () =>
    formatProseGeometryReceipt(prose)
  ).join("\n");
  expect(receipts.match(/非空字数/g)).toHaveLength(10);
  expect(receipts).not.toMatch(/S8|S9|短段|长段|%|≥|≤|必改|需精修|超额/);
});
