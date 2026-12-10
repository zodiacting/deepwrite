import { expect, it } from "vitest";
import { upsertStyleAnchorInAgentsMd } from "@maomaoxiezuo/contracts";
import {
  shortWorkspace,
  expertSection
} from "./short-agent-tools.test-support";
import { applyWritingContextPolicy } from "./writing-context-policy";
import { draftingContextPreparation } from "./drafting-context-prefetch";
import {
  hasCustomStyleAnchorExcerpt,
  loadUserStyleExemplarContext
} from "./writer-style-exemplar";
import type { AgentRunInput } from "./runtime-types";

function run(section = "section-2"): AgentRunInput {
  const workspace = shortWorkspace("draft");
  const anchor = upsertStyleAnchorInAgentsMd(
    "# Book",
    "本书第一章已验收文风片段。",
    "book_chapter_1"
  );
  if (!anchor.ok) throw new Error("anchor");
  workspace.agentsMd = anchor.content;
  workspace.expertDraft.sections = [
    expertSection("section-1", "一", "已保存的前章正文。"),
    expertSection("section-2", "二", "")
  ];
  workspace.activeSectionId = section;
  return {
    sessionId: "s",
    runId: "r",
    prompt: "写正文",
    workspaceContext: { shortWorkspace: workspace }
  };
}
it("automatically uses the first chapter from chapter two onward", async () => {
  const input = run();
  const block = await loadUserStyleExemplarContext(input);
  expect(block).toContain("本书第一章已验收文风片段");
  expect(block).toContain("禁止当作本章剧情事实");
  const prepare = draftingContextPreparation(input)!;
  expect(
    await prepare({ signal: new AbortController().signal, emit: () => {} })
  ).toContain("本书第一章已验收文风片段");
});
it("does not feed a derived anchor into chapter one or planning", async () => {
  expect(await loadUserStyleExemplarContext(run("section-1"))).toBe("");
  const planning = applyWritingContextPolicy(run(), "planning");
  expect(await loadUserStyleExemplarContext(planning)).toBe("");
});
it("prioritizes an explicitly selected user sample over the derived anchor", async () => {
  const input = run();
  input.workspaceContext!.attachedMaterials = [
    {
      id: "user",
      title: "我的样章",
      kind: "draft",
      source: "attached-material",
      content: "用户指定的表达。"
    }
  ];
  expect(await loadUserStyleExemplarContext(input)).toContain("用户指定的表达");
  expect(await loadUserStyleExemplarContext(input)).not.toContain(
    "本书第一章已验收文风片段"
  );
  const anchor = upsertStyleAnchorInAgentsMd(
    "# Book",
    "作者的短锚点",
    "author_prose"
  );
  expect(anchor.ok && hasCustomStyleAnchorExcerpt(anchor.content)).toBe(true);
});

it("removes derived system instructions when a user sample overrides them", () => {
  const input = run();
  input.workspaceContext!.attachedMaterials = [
    {
      id: "u",
      title: "作者样章",
      content: "用户原句",
      kind: "draft",
      source: "attached-material"
    }
  ];
  const scoped = applyWritingContextPolicy(input, "drafting");
  expect(scoped.workspaceContext?.shortWorkspace?.agentsMd).not.toContain(
    "本书第一章已验收文风片段"
  );
});
it("uses an explicit second-section target in preference to the active first section", async () => {
  const input = run("section-1");
  const prepare = draftingContextPreparation(input, "写正文 section-2", {
    role: "drafting"
  })!;
  expect(
    await prepare({ signal: new AbortController().signal, emit: () => {} })
  ).toContain("本书第一章已验收文风片段");
});

it("uses manually selected chapter anchors even while rewriting the first chapter", async () => {
  const input = run("section-1");
  const anchor = upsertStyleAnchorInAgentsMd(
    "# Book",
    "作者手选的第二章语流。",
    "book_chapters",
    [{ id: "section-2", kind: "section", documentId: "body2", title: "第二章" }]
  );
  if (!anchor.ok) throw new Error("anchor");
  input.workspaceContext!.shortWorkspace!.agentsMd = anchor.content;
  const scoped = applyWritingContextPolicy(input, "drafting");
  expect(await loadUserStyleExemplarContext(scoped)).toContain(
    "作者手选的第二章语流"
  );
  expect(
    JSON.stringify(applyWritingContextPolicy(input, "planning"))
  ).not.toContain("作者手选的第二章语流");
});
