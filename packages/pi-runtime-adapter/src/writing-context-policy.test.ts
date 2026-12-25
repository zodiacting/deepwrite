import { expect, it } from "vitest";
import {
  applyWritingContextPolicy,
  WRITING_CONTEXT_POLICIES,
  writingContextRole,
  stripStyleAnchorContext
} from "./writing-context-policy";
import { selectRelevantSkillReferences } from "./workspace-skill-references";
import type { AgentRunInput } from "./runtime-types";

const entry = {
  id: "cloud:prose",
  title: "正文",
  source: "attached-skill" as const,
  content: "方法"
};
const input: AgentRunInput = {
  sessionId: "s",
  runId: "r",
  prompt: "只做规划",
  workspaceContext: {
    attachedSkills: [
      entry,
      { ...entry, id: "cloud:prose:ref:exemplar-x.md", content: "外部剧情" },
      {
        ...entry,
        id: "cloud:prose:ref:micro",
        title: "references/anti-ai-contrastive-examples.md",
        content: "表达对照"
      }
    ],
    attachedMaterials: [
      {
        id: "m",
        title: "用户样章",
        content: "私有样章",
        source: "attached-material",
        kind: "draft"
      }
    ]
  }
};
it("separates planning from user and external prose even when explicitly requested by skill name", () => {
  const scoped = applyWritingContextPolicy(input, "planning");
  expect(JSON.stringify(scoped)).not.toContain("外部剧情");
  expect(JSON.stringify(scoped)).not.toContain("私有样章");
  expect(JSON.stringify(scoped)).not.toContain("表达对照");
});
it("prioritizes author samples over generic prose contrasts", () => {
  const scoped = applyWritingContextPolicy(input, "drafting");
  expect(JSON.stringify(scoped)).toContain("私有样章");
  expect(JSON.stringify(scoped)).not.toContain("外部剧情");
  expect(
    selectRelevantSkillReferences(scoped, [entry], "drafting").map(
      (x) => x.content
    )
  ).not.toContain("表达对照");
});
it("keeps all five roles explicit and local polishing minimal", () => {
  expect(Object.keys(WRITING_CONTEXT_POLICIES)).toEqual([
    "planning",
    "drafting",
    "review",
    "local_polish",
    "style_anchor"
  ]);
  expect(WRITING_CONTEXT_POLICIES.local_polish).toMatchObject({
    userSamples: false,
    externalSamples: false,
    genreCards: false,
    styleAnchor: false,
    previousTail: false
  });
});

it.each(["重写第1章章卡", "不要重写正文，只做规划", "draft chapter 1 outline"])(
  "keeps %s in planning",
  (prompt) => {
    expect(writingContextRole({ ...input, prompt })).toBe("planning");
  }
);
it("does not restore mixed writer history into planning", () => {
  const scoped = applyWritingContextPolicy(
    {
      ...input,
      conversationHistory: [
        {
          role: "assistant",
          content: "PRIVATE_SAMPLE",
          createdAt: "2026-12-09T00:00:00Z"
        }
      ]
    },
    "planning"
  );
  expect(scoped.conversationHistory).toEqual([]);
});
it("strips legacy unmarked anchors only from the runtime copy", () => {
  const text =
    "# Book\n## 本书文风锚点（Style Anchor）\nPRIVATE_SAMPLE\n## 剧情\n事实";
  expect(stripStyleAnchorContext(text)).not.toContain("PRIVATE_SAMPLE");
  expect(stripStyleAnchorContext(text)).toContain("事实");
});

it.each([
  "根据章卡写正文",
  "按当前章卡续写第2章",
  "依据已确认的第 1 章章卡写出正文"
])("keeps %s in drafting", (prompt) => {
  expect(writingContextRole({ ...input, prompt })).toBe("drafting");
});

it("classifies the actual onboarding and daily prose prompts", async () => {
  const { webnovelOnboardingPrompt, webnovelDailyWorkflowPrompts } =
    await import("../../../apps/desktop/src/renderer/src/utils/webnovelOnboardingPrompts");
  for (const locale of ["zh-CN", "en-US"] as const) {
    expect(
      writingContextRole({
        ...input,
        prompt: webnovelOnboardingPrompt(locale, "starterTwo")
      })
    ).toBe("drafting");
    for (const p of webnovelDailyWorkflowPrompts(locale).filter((x) =>
      ["slow_draft", "two_part_draft"].includes(x.id)
    ))
      expect(writingContextRole({ ...input, prompt: p.prompt })).toBe(
        "drafting"
      );
  }
});

it("keeps nested legacy anchor sections out of planning", () => {
  expect(
    stripStyleAnchorContext(
      "## Style Anchor\n### 作者样章\nPRIVATE_SAMPLE\n## 剧情\n事实"
    )
  ).toBe("## 剧情\n事实");
});
it("scopes legacy tool outputs by metadata, not words inside normal material", async () => {
  const { scopedWritingTools } = await import("./writing-context-tools");
  const tool = {
    name: "query_linked_material_entries",
    label: "read",
    description: "read",
    parameters: { type: "object" },
    execute: async () => ({
      content: [
        { type: "text", text: "【物理规则】\n\n测试 sample 及文风用语。" }
      ],
      details: {}
    })
  } as import("@earendil-works/pi-agent-core").AgentTool;
  const result = await scopedWritingTools([tool], "planning")[0]!.execute(
    "a",
    {}
  );
  expect(JSON.stringify(result)).toContain("测试 sample");
  const sample = {
    ...tool,
    execute: async () => ({
      content: [{ type: "text", text: "【作者样章】\n\nPRIVATE_SAMPLE" }],
      details: {}
    })
  } as typeof tool;
  expect(
    JSON.stringify(
      await scopedWritingTools([sample], "planning")[0]!.execute("a", {})
    )
  ).not.toContain("PRIVATE_SAMPLE");
});

it.each(["list", "search", "read"])(
  "filters legacy material %s by entry titles",
  async (mode) => {
    const { queryAttachedMaterials } = await import("./material-catalog");
    const { scopedWritingTools } = await import("./writing-context-tools");
    const items = [
      {
        id: "sample",
        title: "用户样章",
        kind: "draft" as const,
        content: "PRIVATE_SAMPLE",
        source: "attached-material" as const
      },
      {
        id: "facts",
        title: "物理规则",
        kind: "other" as const,
        content: "正文中提到 sample 是取样。",
        source: "attached-material" as const
      }
    ];
    const tool = {
      name: "query_linked_material_entries",
      label: "read",
      description: "read",
      parameters: { type: "object" },
      execute: async () => ({
        content: [
          {
            type: "text",
            text: queryAttachedMaterials(items, {
              mode,
              entry_id: "sample",
              query: ""
            })
          }
        ],
        details: {}
      })
    } as import("@earendil-works/pi-agent-core").AgentTool;
    const result = await scopedWritingTools([tool], "planning")[0]!.execute(
      "a",
      {}
    );
    expect(JSON.stringify(result)).not.toContain("PRIVATE_SAMPLE");
    if (mode !== "read") expect(JSON.stringify(result)).toContain("取样");
  }
);

it.each(["planning", "review", "local_polish"] as const)(
  "never leaks the human prose excerpts into %s",
  (role) => {
    expect(
      JSON.stringify(applyWritingContextPolicy(input, role))
    ).not.toContain("表达对照");
  }
);

it.each(["planning", "drafting", "review"] as const)(
  "uses explicit %s regardless of contradictory wording",
  (conversationRole) => {
    expect(
      writingContextRole({
        ...input,
        conversationRole,
        prompt: "只做规划，然后审稿，写正文"
      })
    ).toBe(conversationRole);
  }
);
it("retains regex fallback only for auto or omitted roles", () => {
  expect(
    writingContextRole({ ...input, conversationRole: "auto", prompt: "写正文" })
  ).toBe("drafting");
  expect(writingContextRole({ ...input, prompt: "审稿" })).toBe("review");
});
it("separates planner, writer and reviewer craft cards", () => {
  const cards = [
    "genre-fantasy.md",
    "anti-ai-slop.md",
    "anti-ai-review.md",
    "reader-poison-checklist.md",
    "anti-ai-contrastive-examples.md"
  ].map((name) => ({
    ...entry,
    id: `cloud:p:ref:${name}`,
    title: `references/${name}`
  }));
  const selected = (role: "planning" | "drafting" | "review") =>
    applyWritingContextPolicy({
      ...input,
      conversationRole: role,
      workspaceContext: { attachedSkills: cards }
    }).workspaceContext!.attachedSkills!.map((s) => s.title);
  expect(selected("planning")).toEqual(["references/genre-fantasy.md"]);
  expect(selected("drafting")).toEqual([
    "references/anti-ai-slop.md",
    "references/anti-ai-contrastive-examples.md"
  ]);
  expect(selected("review")).toEqual([
    "references/genre-fantasy.md",
    "references/anti-ai-review.md",
    "references/reader-poison-checklist.md"
  ]);
});

it.each(["planning", "review"] as const)(
  "restores only the explicit %s channel history after restart",
  (conversationRole) => {
    const conversationHistory = [
      {
        role: "user" as const,
        content: "本通道上轮确认的决定",
        createdAt: "2026-12-09T00:00:00Z"
      }
    ];
    for (const workspace of ["shortWorkspace", "longWorkspace"]) {
      const scoped = applyWritingContextPolicy({
        ...input,
        conversationRole,
        conversationHistory,
        workspaceContext: {
          ...input.workspaceContext,
          [workspace]: {}
        }
      });
      expect(scoped.conversationHistory).toEqual(conversationHistory);
      expect(JSON.stringify(scoped)).not.toContain("私有样章");
    }
  }
);

it.each(["去AI味", "去除 AI 味", "消除ai味", "remove AI tone"])(
  "routes explicit %s to local polish instead of planning",
  (prompt) => {
    expect(writingContextRole({ ...input, prompt })).toBe("local_polish");
  }
);

it("recovers only the genre header of an old preset, never the voice or an author's imitation", async () => {
  const { upsertStyleAnchorInAgentsMd } =
    await import("@maomaoxiezuo/contracts");
  const { shortWorkspace } = await import("./short-agent-tools.test-support");
  for (const source of [undefined, "initial_preset", "author_prose"] as const) {
    const anchor = upsertStyleAnchorInAgentsMd(
      "已知事实：钥匙在门外。",
      "《旧书》的初始文风锚点（世情 · 旧式家庭｜匹配标签：世情反杀｜A档）：PRIVATE_VOICE\nPRIVATE_SAMPLE",
      source
    );
    if (!anchor.ok) throw Error("fixture");
    const run = {
      ...input,
      workspaceContext: {
        shortWorkspace: { ...shortWorkspace("draft"), agentsMd: anchor.content }
      }
    };
    const scoped = applyWritingContextPolicy(run, "planning");
    const notes = scoped.workspaceContext!.shortWorkspace!.agentsMd!;
    expect(notes).toContain("钥匙在门外");
    expect(notes.includes("世情反杀")).toBe(source !== "author_prose");
    expect(notes).not.toMatch(/PRIVATE_|文风锚点/);
    expect(applyWritingContextPolicy(scoped, "planning")).toEqual(scoped);
    expect(run.workspaceContext.shortWorkspace.agentsMd).toContain(
      "PRIVATE_SAMPLE"
    );
  }
});
