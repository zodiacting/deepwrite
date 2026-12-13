import { expect, it } from "vitest";
import { workspace } from "./long-agent-tools.test-support";
import { applyWritingContextPolicy } from "./writing-context-policy";
import { proseVoiceReference } from "./prose-voice-reference";
import { scopedWritingTools } from "./writing-context-tools";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import type { AgentRunInput } from "./runtime-types";
const body =
  "# SOURCE_TITLE\nsource-hash: metadata\n<!-- voice-tags: 历史|historical -->\n<!-- human-excerpt:1:start -->\n> VOICE_TEXT\n<!-- human-excerpt:1:end -->\n## plot-analysis\nOUTSIDE_PLOT";
const sample = {
  id: "cloud:prose:ref:opaque",
  title: "references/anti-ai-contrastive-examples.md",
  content: body,
  source: "attached-skill" as const
};
const input: AgentRunInput = {
  sessionId: "s",
  runId: "r",
  prompt: "写正文",
  workspaceContext: {
    attachedSkills: [sample],
    longWorkspace: {
      ...workspace("long", "draft", "chapter_one"),
      genre: "历史"
    }
  }
};
it("keeps only bounded excerpts and an explicit no-plot boundary", () => {
  const text = proseVoiceReference(body, false, "历史");
  expect(text).toContain("VOICE_TEXT");
  expect(text).toContain("禁止带入");
  for (const word of ["SOURCE_TITLE", "metadata", "OUTSIDE_PLOT"])
    expect(text).not.toContain(word);
});
it("keeps raw source out of all non-drafting roles", () => {
  for (const role of ["planning", "review", "local_polish"] as const)
    expect(
      applyWritingContextPolicy(input, role).workspaceContext?.attachedSkills
    ).toEqual([]);
  expect(
    applyWritingContextPolicy(input, "drafting").workspaceContext
      ?.attachedSkills?.[0]?.content
  ).toContain("VOICE_TEXT");
});
it("suppresses generic snippets when the author supplies a style sample", () => {
  const scoped = applyWritingContextPolicy(
    {
      ...input,
      workspaceContext: {
        ...input.workspaceContext,
        attachedMaterials: [
          {
            id: "author",
            title: "用户样章",
            kind: "draft",
            source: "attached-material",
            content: "AUTHOR_VOICE"
          }
        ]
      }
    },
    "drafting"
  );
  expect(scoped.workspaceContext?.attachedSkills).toEqual([]);
});
it("applies the same stripping to an explicit skill-tool read", async () => {
  const tool = {
    name: "load_skill",
    label: "load",
    description: "load",
    parameters: { type: "object" },
    execute: async () => ({
      content: [{ type: "text", text: sample.title + "\n" + body }],
      details: {}
    })
  } as AgentTool;
  const result = await scopedWritingTools(
    [tool],
    "drafting",
    false,
    "历史"
  )[0]!.execute("call", { name: sample.id });
  expect(JSON.stringify(result)).toContain("VOICE_TEXT");
  expect(JSON.stringify(result)).not.toContain("OUTSIDE_PLOT");
  const denied = await scopedWritingTools([tool], "drafting", true)[0]!.execute(
    "call",
    { name: sample.id }
  );
  expect(JSON.stringify(denied)).not.toContain("VOICE_TEXT");
});

it("loads historical excerpts only for a matching genre and remains idempotent", async () => {
  const { readFileSync } = await import("node:fs");
  for (const kind of ["long", "short"]) {
    const suffix = kind === "short" ? "-short" : "";
    const raw = readFileSync(
      new URL(
        `../../../resources/cloud-writing/webnovel-${kind}/maomao-webnovel-${kind}-prose/references/anti-ai-contrastive-examples${suffix}.md`,
        import.meta.url
      ),
      "utf8"
    );
    expect(proseVoiceReference(raw, false, "仙侠 修仙种田")).toBe("");
    expect(proseVoiceReference(raw, false, "悬疑 都市")).toBe("");
    const historical = proseVoiceReference(raw, false, "历史 古代种田");
    expect(historical).toContain("片段 1");
    expect(historical).not.toMatch(/https:|excerpt-sha256|来源链接/);
    expect(proseVoiceReference(historical, false, "历史")).toBe(historical);
  }
});
