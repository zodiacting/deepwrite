import { expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { genreProseMethod } from "./genre-prose-method";
import { applyWritingContextPolicy } from "./writing-context-policy";
import { scopedWritingTools } from "./writing-context-tools";
import type { AgentTool } from "@earendil-works/pi-agent-core";

const card = {
  id: "cloud:market:ref:genre-xuanhuan-xianxia.md",
  title: "references/genre-xuanhuan-xianxia.md",
  source: "attached-skill" as const,
  content:
    "<!-- maomao:suite-keywords: 修仙种田 -->\n<!-- maomao:prose-method:start -->\nPURE_METHOD\n<!-- maomao:prose-method:end -->\n## 引擎\nOUTSIDE_PLOT"
};
it("restores only reviewed method sections and keeps scoping idempotent", () => {
  const input = {
    runId: "r",
    sessionId: "s",
    prompt: "写正文",
    workspaceContext: {
      attachedSkills: [
        card,
        {
          ...card,
          id: "cloud:market:ref:genre-legacy.md",
          content: "LEGACY_PLOT"
        }
      ]
    }
  };
  const scoped = applyWritingContextPolicy(input, "drafting");
  expect(scoped.workspaceContext?.attachedSkills).toHaveLength(1);
  expect(JSON.stringify(scoped)).toContain("PURE_METHOD");
  expect(JSON.stringify(scoped)).toContain("suite-keywords");
  expect(JSON.stringify(scoped)).not.toMatch(/OUTSIDE_PLOT|LEGACY_PLOT/);
  expect(applyWritingContextPolicy(scoped, "drafting")).toEqual(scoped);
  expect(input.workspaceContext.attachedSkills[0]?.content).toContain(
    "OUTSIDE_PLOT"
  );
});
it("uses the same method boundary for explicit tool reads and streaming previews", async () => {
  const update = vi.fn();
  const tool = {
    name: "load_skill",
    label: "load",
    description: "load",
    parameters: { type: "object" },
    execute: async (_id, _args, _signal, onUpdate) => {
      const result = {
        content: [
          { type: "text" as const, text: card.title + "\n" + card.content }
        ],
        details: {}
      };
      onUpdate?.(result);
      return result;
    }
  } as AgentTool;
  const result = await scopedWritingTools([tool], "drafting")[0]!.execute(
    "read",
    { name: card.id },
    undefined,
    update
  );
  expect(update).not.toHaveBeenCalled();
  expect(JSON.stringify(result)).toContain("PURE_METHOD");
  expect(JSON.stringify(result)).not.toContain("OUTSIDE_PLOT");
});
it.each([
  ["long", "market", 7],
  ["short", "structure", 4]
] as const)(
  "ships a separate prose method for every %s genre without its planning examples",
  (kind, skill, count) => {
    const directory = new URL(
      `../../../resources/cloud-writing/webnovel-${kind}/maomao-webnovel-${kind}-${skill}/references/`,
      import.meta.url
    );
    const names = readdirSync(directory).filter((name) =>
      /^genre-.*\.md$/.test(name)
    );
    expect(names).toHaveLength(count);
    const planning = new Set<string>();
    for (const name of names) {
      const raw = readFileSync(new URL(name, directory), "utf8");
      const method = genreProseMethod(raw)!;
      expect(method).toContain("正文题材方法");
      if (kind === "long") expect(method).toContain("suite-keywords");
      const plan = raw
        .split("<!-- maomao:prose-method:end -->")[1]!
        .split(
          kind === "long" ? "## 二、引擎（可选故事驱动）" : "## 规划时看什么"
        )[1]!
        .split("## 三、")[0]!
        .trim();
      expect(method).not.toContain(plan);
      planning.add(plan);
      expect(method).not.toMatch(/## (?:一|二)|引擎|固定.{0,3}比例/);
      expect(genreProseMethod(method)).toBe(method);
    }
    expect(planning.size).toBe(count);
  }
);
