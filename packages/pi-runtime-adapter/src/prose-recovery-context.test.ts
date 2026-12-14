import { expect, it } from "vitest";
import {
  DEFAULT_LONG_AGENT_PROFILES,
  NOVEL_NARRATIVE_PRIORITY
} from "@maomaoxiezuo/contracts";
import { buildEffectiveSystemPrompt } from "./prompts-system";
import { applyWritingContextPolicy } from "./writing-context-policy";
import { workspace } from "./long-agent-tools.test-support";
import { shortWorkspace, shortProfile } from "./short-agent-tools.test-support";
import { screenplayWorkspace, scriptAgentProfile } from "./index.test-support";

it("protects old-book facts and author rules without rewriting saved content", () => {
  const agentsMd =
    "# 作者规则\n保持冷幽默，不写夸张表演。\n<!-- maomao:track-preset:start -->\n主力段落10–35字\n<!-- maomao:track-preset:end -->";
  const original = {
    runId: "r",
    sessionId: "s",
    prompt: "按章卡续写正文",
    longAgentProfile: {
      ...DEFAULT_LONG_AGENT_PROFILES[0]!,
      systemPrompt: "作者自定角色提示"
    },
    workspaceContext: {
      longWorkspace: { ...workspace("long", "draft", "chapter_one"), agentsMd }
    }
  };
  const scoped = applyWritingContextPolicy(original);
  const text = buildEffectiveSystemPrompt(undefined, scoped);
  expect(text).toContain("作者自定角色提示");
  expect(text).toContain(NOVEL_NARRATIVE_PRIORITY["zh-CN"]);
  expect(text).toContain("按需读取该人物的 core_profile");
  expect(original.workspaceContext.longWorkspace.agentsMd).toBe(agentsMd);
  expect(scoped.workspaceContext?.longWorkspace?.agentsMd).toBe(agentsMd);
});
it.each([
  [
    "zh-CN",
    "不从第一道难题反推",
    "旁白、场景、动作、神态、心理、回忆、时间转场和对白",
    "核对、质疑、强调"
  ],
  [
    "en-US",
    "do not reverse-engineer",
    "Narration, setting, movement, expressions, thoughts, memories, transitions and dialogue",
    "Repeat for verification"
  ]
] as const)(
  "keeps character and speech guidance for custom novel roles (%s)",
  (promptLocale, premise, dialogue, repetition) => {
    const common = { runId: "r", sessionId: "s", prompt: "test", promptLocale };
    for (const conversationRole of [
      "planning",
      "drafting",
      "review"
    ] as const) {
      const text = buildEffectiveSystemPrompt(undefined, {
        ...common,
        conversationRole,
        longAgentProfile: {
          ...DEFAULT_LONG_AGENT_PROFILES[0]!,
          systemPrompt: "Custom voice"
        },
        workspaceContext: {
          longWorkspace: workspace("long", "draft", "chapter_one")
        }
      });
      expect(text).toContain("Custom voice");
      expect(text).toContain(premise);
      expect(text.split(dialogue)).toHaveLength(2);
      expect(text).toContain(repetition);
    }
    const short = buildEffectiveSystemPrompt(undefined, {
      ...common,
      agentProfile: { ...shortProfile(), systemPrompt: "Custom voice" },
      workspaceContext: { shortWorkspace: shortWorkspace("draft") }
    });
    for (const rule of [premise, dialogue, repetition])
      expect(short).toContain(rule);
    const script = buildEffectiveSystemPrompt(undefined, {
      ...common,
      scriptAgentProfile: scriptAgentProfile(),
      workspaceContext: { scriptWorkspace: screenplayWorkspace() }
    });
    for (const rule of [premise, dialogue, repetition])
      expect(script).not.toContain(rule);
  }
);

it("applies recovery to short novels and leaves screenplays in their own format", () => {
  const common = { runId: "r", sessionId: "s", prompt: "续写正文" };
  const short = buildEffectiveSystemPrompt(undefined, {
    ...common,
    agentProfile: shortProfile(),
    workspaceContext: { shortWorkspace: shortWorkspace("draft") }
  });
  const script = buildEffectiveSystemPrompt(undefined, {
    ...common,
    scriptAgentProfile: scriptAgentProfile(),
    workspaceContext: { scriptWorkspace: screenplayWorkspace() }
  });
  expect(short).toContain(NOVEL_NARRATIVE_PRIORITY["zh-CN"]);
  expect(script).not.toContain(NOVEL_NARRATIVE_PRIORITY["zh-CN"]);
  expect(script).toContain("剧本正文格式硬约束");
});

it("injects one narrative priority and keeps planning instructions out of prose generation", async () => {
  const { NOVEL_CHAPTER_PLAN_RULES, LONG_ROLLING_PLAN_RULES } =
    await import("@maomaoxiezuo/contracts");
  const input = {
    runId: "r",
    sessionId: "s",
    prompt: "按已确认章卡写正文",
    conversationRole: "drafting" as const,
    longAgentProfile: DEFAULT_LONG_AGENT_PROFILES[0]!,
    workspaceContext: {
      longWorkspace: workspace("long", "draft", "chapter_one")
    }
  };
  const prompt = buildEffectiveSystemPrompt(undefined, input);
  expect(prompt.split(NOVEL_NARRATIVE_PRIORITY["zh-CN"])).toHaveLength(2);
  expect(prompt).not.toContain(NOVEL_CHAPTER_PLAN_RULES["zh-CN"]);
  expect(prompt).not.toContain(LONG_ROLLING_PLAN_RULES["zh-CN"]);
});

it.each(["zh-CN", "en-US"] as const)(
  "routes long reader guidance with custom prompts in %s",
  (promptLocale) => {
    const promptFor = (conversationRole: "planning" | "drafting" | "review") =>
      buildEffectiveSystemPrompt(undefined, {
        runId: "r",
        sessionId: "s",
        prompt: "继续",
        promptLocale,
        conversationRole,
        longAgentProfile: {
          ...DEFAULT_LONG_AGENT_PROFILES[0]!,
          systemPrompt: "custom"
        },
        workspaceContext: {
          longWorkspace: workspace("long", "draft", "chapter_one")
        }
      });
    const zh = promptLocale === "zh-CN";
    const field = zh
      ? "第七项「读者体验」"
      : "seventh field, Reader experience";
    expect(promptFor("planning")).toContain(field);
    expect(promptFor("planning")).toContain(
      zh ? "黄金三章和后续十章逐章衔接" : "opening three and next ten chapters"
    );
    expect(promptFor("drafting")).not.toContain(field);
    expect(promptFor("drafting")).toContain(
      zh ? "预期感受不入事实账本" : "or the ledger"
    );
    expect(promptFor("review")).toContain(
      zh ? "实际感受由作者连读判断" : "actual reading impact to the author"
    );
  }
);

it("keeps relevant character and world discovery bounded during drafting", async () => {
  const { renderLongDraftingDirectory } =
    await import("./prompts-long-directory");
  const original = workspace("long", "draft", "chapter_one");
  const characters = Array.from({ length: 30 }, (_, i) => ({
    id: `character_${i}`,
    name: `人物${i}号`,
    group: "protagonist",
    order: i
  }));
  const items = Array.from({ length: 40 }, (_, i) => ({
    itemId: `world_${i}`,
    title: `规则${i}项`,
    order: i
  }));
  const snapshot = {
    ...original,
    navigation: { ...original.navigation, characters },
    worldbuildingDirectory: {
      omittedCategoryCount: 0,
      categories: [
        {
          categoryId: "rules",
          title: "规则",
          order: 0,
          format: "list" as const,
          itemCount: items.length,
          items,
          omittedItemCount: 0
        }
      ]
    }
  };
  const text = renderLongDraftingDirectory(snapshot, "人物29号遇到规则39项");
  expect(text).toContain("人物29号（id=character_29）");
  expect(text).toContain("规则39项（id=world_39）");
  expect(text.match(/id=character_/g)).toHaveLength(12);
  expect(text.match(/（id=world_/g)).toHaveLength(16);
  expect(text).toContain("按名称 search");
  expect(snapshot.navigation.characters).toHaveLength(30);
});
