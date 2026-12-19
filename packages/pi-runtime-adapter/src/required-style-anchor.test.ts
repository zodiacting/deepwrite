import { expect, it } from "vitest";
import {
  upsertStyleAnchorInAgentsMd,
  type InitialStyleAnchor
} from "@maomaoxiezuo/contracts";
import { shortProfile, shortWorkspace } from "./short-agent-tools.test-support";
import {
  profile,
  workspace,
  documentExecutor,
  fixtureIndex
} from "./long-agent-tools.test-support";
import type { AgentRunInput } from "./runtime-types";
import { requiredStyleAnchorPreparation } from "./required-style-anchor";
import { ConversationAgentCache } from "./kernel/run-agent";
import { AgentRunKernel } from "./kernel/run-kernel";
import { AgentUserInputBroker } from "./user-input-broker";
import { planWorkspaceRun } from "./workspace-run-plan";
import { PiAgentRuntimeAdapter } from "./adapter";

const sample: InitialStyleAnchor = {
  id: "fixture",
  title: "Fixture source",
  author: "Fixture author",
  chapter: "Chapter 1",
  sourceId: "fixture",
  sha256: "a".repeat(64),
  excerpt:
    "Fixture prose, supplied by the author, with dialogue and narration.\n\n"
      .repeat(12)
      .trim()
};
function input(agentsMd = ""): AgentRunInput {
  return {
    runId: "r",
    sessionId: "s",
    prompt: "写第二章正文",
    workspaceContext: {
      shortWorkspace: { ...shortWorkspace("draft"), agentsMd }
    }
  };
}
const preparation = { signal: new AbortController().signal, emit: () => {} };
function initial() {
  const saved = upsertStyleAnchorInAgentsMd(
    "",
    sample.excerpt,
    "initial_excerpt",
    [],
    sample
  );
  if (!saved.ok) throw Error("fixture");
  return saved.content;
}
it("injects the real source before writing and rejects damaged initial passages", async () => {
  expect(
    await requiredStyleAnchorPreparation(input(initial()))!(preparation)
  ).toContain(sample.excerpt);
  const prompt = await requiredStyleAnchorPreparation(input(initial()))!(
    preparation
  );
  expect(prompt).toContain(sample.chapter);
  expect(prompt).toContain("作者指定的真实样章是本轮最高优先级");
  expect(prompt).toContain("优先写自然短句");
  expect(prompt).toContain("完全可以一行一句");
  expect(prompt).toContain("作者本轮的用词要求优先于样章");
  expect(prompt).toContain("旁白、动作、神态、心理、转场都和对白一样要顺口");
  expect(prompt).toContain("没有对白的段落");
  expect(prompt).not.toContain("每句必须单独一行");
  expect(prompt).toContain("先让人物用自己的话把眼前的利害想明白，再行动");
  await expect(
    requiredStyleAnchorPreparation(
      input(initial().replace("Fixture prose,", "Damaged prose,"))
    )!(preparation)
  ).rejects.toThrow("尚未读取");
});
it("a manual chapter selection replaces initial and attached examples", async () => {
  const saved = upsertStyleAnchorInAgentsMd(
    initial(),
    "Author selected chapter prose.",
    "book_chapters",
    [{ id: "c", documentId: "body", title: "Chapter 2", kind: "chapter" }]
  );
  if (!saved.ok) throw Error("fixture");
  const run = input(saved.content);
  run.workspaceContext!.attachedMaterials = [
    {
      id: "m",
      title: "样章",
      source: "attached-material",
      content: "Old material sample"
    }
  ];
  const text = await requiredStyleAnchorPreparation(run)!(preparation);
  expect(text).toContain("Author selected chapter prose.");
  expect(text).not.toContain(sample.excerpt);
  expect(text).not.toContain("Old material sample");
});
it.each(["initial_preset", "fingerprint", "book_chapter_1"] as const)(
  "does not mistake %s for an author-selected real sample",
  async (source) => {
    const saved = upsertStyleAnchorInAgentsMd(
      "",
      "generic slogan or machine generated statistics",
      source
    );
    if (!saved.ok) throw Error("fixture");
    await expect(
      requiredStyleAnchorPreparation(input(saved.content))!(preparation)
    ).rejects.toThrow("尚未读取");
  }
);
it("excludes planning and review and honors cancellation", async () => {
  expect(
    requiredStyleAnchorPreparation({ ...input(), conversationRole: "planning" })
  ).toBeUndefined();
  expect(
    requiredStyleAnchorPreparation({ ...input(), conversationRole: "review" })
  ).toBeUndefined();
  const controller = new AbortController();
  controller.abort();
  await expect(
    requiredStyleAnchorPreparation(input(initial()))!({
      ...preparation,
      signal: controller.signal
    })
  ).rejects.toThrow();
});
it("also enforces the passage when continuing from the drafting workspace", async () => {
  await expect(
    requiredStyleAnchorPreparation({ ...input(), prompt: "继续" })!(preparation)
  ).rejects.toThrow("尚未读取");
  const custom =
    "## 作者文风锚点\n\nAuthor supplied paragraph.\n\n## Other rules\nDo not treat this as prose.";
  const loaded = await requiredStyleAnchorPreparation(input(custom))!(
    preparation
  );
  expect(loaded).toContain("Author supplied paragraph.");
  expect(loaded).not.toContain("Do not treat this as prose.");
});
it("stops the actual run kernel before the model can produce a draft without a sample", async () => {
  const runtime = {
    mode: "local-faux" as const,
    provider: "fixture",
    model: "fixture"
  };
  const kernel = new AgentRunKernel({
    agents: new ConversationAgentCache(new Map(), {}),
    userInputBroker: new AgentUserInputBroker(),
    idleTimeoutMs: 0,
    tokensPerSecond: 0,
    evaluationMode: false,
    retryPolicy: { delaysMs: [] },
    describe: () => runtime
  });
  const events = [];
  for await (const event of kernel.run(
    planWorkspaceRun(input(), { toolExecutionHooks: {} })
  ))
    events.push(event);
  expect(
    events.some(
      (event) =>
        event.type === "agent.error" &&
        event.payload.message.includes("尚未读取")
    )
  ).toBe(true);
  expect(events.some((event) => event.type === "agent.completed")).toBe(false);
});

it("puts the actual sourced passage in the model-visible context before a successful first run", async () => {
  const runtime = new PiAgentRuntimeAdapter({
    tokensPerSecond: 0,
    evaluationMode: true
  });
  const events = [];
  for await (const event of runtime.start(input(initial()))) events.push(event);
  expect(events.some((event) => event.type === "agent.completed")).toBe(true);
  const snapshot = JSON.stringify(
    events.find((event) => event.type === "agent.evaluation_snapshot")
  );
  expect(snapshot).toContain("写前必读的真实文风锚点");
  expect(snapshot).toContain(sample.title);
  expect(snapshot).toContain("Fixture prose, supplied by the author");
});

it.each(["long", "short"])(
  "keeps the %s sample out of book facts and puts voice guidance after craft on every turn",
  async (kind) => {
    const runtime = new PiAgentRuntimeAdapter({
      tokensPerSecond: 0,
      evaluationMode: true
    });
    const agentsMd = `本书事实：客人还没有走。\n${initial()}\n## 作者要求\n保留方言。`;
    const book =
      kind === "long"
        ? {
            longWorkspace: {
              ...workspace("long", "draft", "chapter_one"),
              agentsMd
            }
          }
        : { shortWorkspace: { ...shortWorkspace("draft"), agentsMd } };
    const planning = {
      id: `cloud:maomao-webnovel-${kind === "long" ? "long-pacing" : "short-structure"}`,
      title: "规划手册",
      source: "attached-skill" as const,
      content: "PLANNING_QUOTA"
    };
    const run: AgentRunInput = {
      ...input(),
      ...(kind === "long"
        ? {
            longAgentProfile: profile("long"),
            longCommandExecutor: documentExecutor(fixtureIndex())
          }
        : { agentProfile: shortProfile() }),
      workspaceContext: {
        ...book,
        attachedSkills: [
          planning,
          {
            id: "cloud:fixture-method",
            title: "写作方法",
            source: "attached-skill",
            kind: "other",
            content: "FIXTURE_CRAFT"
          }
        ]
      }
    };
    for (const prompt of ["写第二章正文", "续写正文"]) {
      const events = [];
      for await (const event of runtime.start({
        ...run,
        runId: prompt,
        prompt
      }))
        events.push(event);
      const snapshot = events.find(
        (event) => event.type === "agent.evaluation_snapshot"
      )?.payload.snapshot;
      expect(snapshot).toBeDefined();
      const system = snapshot!.systemPrompt;
      const visible = `${system}\n${snapshot!.runtimeContext.text}`;
      expect(
        events.filter((event) => event.type === "agent.tool_completed")
      ).toHaveLength(2);
      expect(visible).not.toContain(planning.content);
      expect(visible).not.toContain("maomao:initial-style-source");
      expect(visible).toContain("客人还没有走");
      expect(visible).toContain("保留方言");
      expect(system.split(sample.excerpt)).toHaveLength(2);
      expect(snapshot!.runtimeContext.text).not.toContain("Fixture prose");
      expect(system).toContain("FIXTURE_CRAFT");
      expect(system.indexOf(sample.excerpt)).toBeGreaterThan(
        system.indexOf("FIXTURE_CRAFT")
      );
      expect(
        system.slice(system.indexOf(sample.excerpt) + sample.excerpt.length)
      ).toContain("大白话");
      expect(system).toContain("换个名字再演一遍");
      expect(system).toContain("不输出检查过程");
    }
    const events = [];
    for await (const event of runtime.start({
      ...run,
      runId: "outline",
      conversationRole: "planning",
      prompt: "只写大纲"
    }))
      events.push(event);
    const outline = events.find(
      (event) => event.type === "agent.evaluation_snapshot"
    )?.payload.snapshot;
    expect(outline?.systemPrompt).toContain(planning.content);
    expect(outline?.systemPrompt).not.toContain("【正文要让人一口气读懂】");
    expect(JSON.stringify(outline)).not.toContain("Fixture prose");
    expect(book.longWorkspace?.agentsMd ?? book.shortWorkspace?.agentsMd).toBe(
      agentsMd
    );
  }
);

it("keeps an explicit author prose anchor ahead of older attached material", async () => {
  const saved = upsertStyleAnchorInAgentsMd(
    initial(),
    "New author selected passage.",
    "author_prose"
  );
  if (!saved.ok) throw Error("fixture");
  const run = input(saved.content);
  run.workspaceContext!.attachedMaterials = [
    {
      id: "m",
      title: "样章",
      source: "attached-material",
      content: "Older material prose."
    }
  ];
  const text = await requiredStyleAnchorPreparation(run)!(preparation);
  expect(text).toContain("New author selected passage.");
  expect(text).not.toContain("Older material prose.");
});
