import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PiAgentRuntimeAdapter } from "./adapter";
import {
  selectedSkillMethods,
  selectedSkillMethodsForChild,
  selectedSkillPreparation
} from "./workspace-selected-skills";
import { buildAttachedSkillTool } from "./resolve-attached-skill";
import {
  DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES,
  upsertStyleAnchorInAgentsMd
} from "@maomaoxiezuo/contracts";
import {
  shortProfile,
  shortWorkspace,
  toolByName,
  resultText
} from "./short-agent-tools.test-support";
import { planWorkspaceRun } from "./workspace-run-plan";
import { emptyContextRefs } from "./kernel/context";
import type { AgentRunInput, AgentRuntimeEvent } from "./runtime-types";
import {
  profile as longProfile,
  workspace as longWorkspace
} from "./long-agent-tools.test-support";

const authorAnchor = upsertStyleAnchorInAgentsMd(
  "",
  "The porter folded the receipt twice and waited by the door.",
  "author_prose"
);
if (!authorAnchor.ok) throw Error("fixture");

const entry = {
  id: "cloud:selected-method",
  title: "云端技能 · 测试方法",
  description: "先核对来源，再写作",
  content: "PRIVATE_SELECTED_METHOD",
  kind: "other" as const,
  source: "attached-skill" as const
};

async function collect(runtime: PiAgentRuntimeAdapter, input: AgentRunInput) {
  const events: AgentRuntimeEvent[] = [];
  for await (const event of runtime.start(input)) events.push(event);
  return events;
}

it.each(["", "-short"])(
  "preloads separate prose cards for 03 and 04 (%s)",
  (suffix) => {
    const ref = (filename: string, content: string) => ({
      ...entry,
      id: `${entry.id}:ref:${filename}`,
      title: `references/${filename}`,
      content
    });
    const attachedSkills = [
      entry,
      ref(`anti-ai-slop${suffix}.md`, "WRITER_CARD"),
      ref(`anti-ai-review${suffix}.md`, "REVIEW_CARD"),
      ref("reader-poison-checklist.md", "POISON_CARD")
    ];
    const input: AgentRunInput = {
      runId: "preload",
      sessionId: "preload",
      prompt: "审稿版与写作版",
      workspaceContext: {
        shortWorkspace: shortWorkspace("draft"),
        attachedSkills
      }
    };
    const writer = { id: "prose_writer", name: "03 主笔" };
    const reviewer = { id: "review_editor", name: "04 审稿" };
    expect(selectedSkillMethodsForChild(input, writer)).toContain(
      "WRITER_CARD"
    );
    expect(selectedSkillMethodsForChild(input, writer)).not.toContain(
      "REVIEW_CARD"
    );
    const review = selectedSkillMethodsForChild(input, reviewer);
    for (const text of ["REVIEW_CARD", "POISON_CARD"])
      expect(review).toContain(text);
    expect(review).not.toContain("WRITER_CARD");
    expect(selectedSkillMethods(input)).not.toContain("WRITER_CARD");
    expect(
      selectedSkillMethodsForChild(
        {
          ...input,
          workspaceContext: { attachedSkills: attachedSkills.slice(1) }
        },
        reviewer
      )
    ).not.toContain("REVIEW_CARD");
  }
);

describe("required selected skill loading", () => {
  it.each(["planning", "review", "drafting"] as const)(
    "loads the real history genre card through the %s tool boundary",
    async (conversationRole) => {
      const content = readFileSync(
        new URL(
          "../../../resources/cloud-writing/webnovel-long/maomao-webnovel-long-market/references/genre-history-farming-era.md",
          import.meta.url
        ),
        "utf8"
      );
      expect(content.endsWith("\n")).toBe(true);
      const market = { ...entry, id: "cloud:maomao-webnovel-long-market" };
      const genre = {
        ...entry,
        id: `${market.id}:ref:123456abcdef`,
        title: "云端技能 · 测试方法 / references/genre-history-farming-era.md",
        description: "历史 种田 年代",
        content
      };
      const voice = {
        ...entry,
        id: `${market.id}:ref:abcdef123456`,
        title:
          "云端技能 · 测试方法 / references/anti-ai-contrastive-examples.md",
        content: readFileSync(
          new URL(
            "../../../resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/references/anti-ai-contrastive-examples.md",
            import.meta.url
          ),
          "utf8"
        )
      };
      const events = await collect(
        new PiAgentRuntimeAdapter({ tokensPerSecond: 0, evaluationMode: true }),
        {
          runId: `genre-${conversationRole}`,
          sessionId: `genre-${conversationRole}`,
          prompt: "宋朝历史开篇",
          conversationRole,
          longAgentProfile: longProfile("long"),
          workspaceContext: {
            longWorkspace: {
              ...longWorkspace("long", "draft", "chapter_one"),
              genre: "历史",
              agentsMd: authorAnchor.content
            },
            attachedSkills: [market, genre, voice]
          }
        }
      );
      const loaded = events.filter(
        (event) => event.type === "agent.tool_completed"
      );
      // The author anchor replaces the generic voice card in drafting.
      expect(loaded).toHaveLength(2);
      expect(loaded.every((event) => !event.payload.isError)).toBe(true);
      expect(events.some((event) => event.type === "agent.completed")).toBe(
        true
      );
      expect(events.some((event) => event.type === "agent.error")).toBe(false);
      expect(events.indexOf(loaded[1]!)).toBeLessThan(
        events.findIndex((event) => event.type === "agent.turn_started")
      );
      const system = events.find(
        (event) => event.type === "agent.evaluation_snapshot"
      )?.payload.snapshot.systemPrompt;
      // Compare the actual non-prose part of the version under test, rather
      // than a sentence that may have been removed from the source card.
      const planning = content
        .split("<!-- maomao:prose-method:end -->")[1]
        ?.trim();
      expect(planning).toBeTruthy();
      expect(system).toContain("叙述不必仿古");
      if (conversationRole !== "planning") {
        expect(system).not.toContain(market.content);
        expect(system).not.toContain(planning!);
      } else {
        expect(system).toContain(market.content);
        expect(system).toContain(planning!);
      }
      expect(JSON.stringify(loaded)).not.toContain("正文题材方法");
      expect(JSON.stringify(loaded)).not.toContain("仅供语流参考的短片段");
      expect(
        loaded.every((event) =>
          event.payload.resultSummary?.includes("已载入云端技能")
        )
      ).toBe(true);
    }
  );

  it("still rejects a loader that returns only part of the selected body", async () => {
    const skill = { ...entry, content: "FIRST_LINE\nMISSING_LINE\n" };
    const input: AgentRunInput = {
      runId: "partial-load",
      sessionId: "partial-load",
      prompt: "继续",
      workspaceContext: { attachedSkills: [skill] }
    };
    const prepare = selectedSkillPreparation(
      input,
      [buildAttachedSkillTool([{ ...skill, content: "FIRST_LINE" }])],
      new PiAgentRuntimeAdapter().describe()
    )!;
    await expect(
      prepare({
        signal: new AbortController().signal,
        emit: () => {}
      })
    ).rejects.toThrow("未能加载");
  });

  it.each([
    "maomao-webnovel-long-team",
    "maomao-webnovel-short-team",
    "maomao-shortdrama-team"
  ])(
    "authenticates %s while keeping orchestration out of the writer's tools and history recovery",
    async (teamId) => {
      const teamEntry = {
        ...entry,
        id: `cloud:${teamId}`,
        title: "队长手册",
        content: "TEAM_ONLY_DISPATCH_INSTRUCTIONS"
      };
      const teamReference = {
        ...teamEntry,
        id: `${teamEntry.id}:ref:room-contract.md`,
        title: "队长编排参考",
        content: "TEAM_ONLY_DISPATCH_REFERENCE"
      };
      const input: AgentRunInput = {
        sessionId: "team-skill-session",
        runId: "team-skill-run",
        prompt: "写一段正文",
        agentProfile: shortProfile(),
        contextCompactionSettings: { enabled: true, budgetTokens: 160_000 },
        workspaceContext: {
          shortWorkspace: {
            ...shortWorkspace("draft"),
            agentsMd: authorAnchor.content
          },
          attachedSkills: [entry, teamEntry, teamReference]
        }
      };
      const runtime = new PiAgentRuntimeAdapter({
        tokensPerSecond: 0,
        evaluationMode: true
      });
      const events = await collect(runtime, input);
      expect(
        events.filter(({ type }) => type === "agent.tool_completed")
      ).toHaveLength(2);
      const snapshot = JSON.stringify(
        events.find(({ type }) => type === "agent.evaluation_snapshot")
      );
      expect(snapshot).toContain(entry.content);
      expect(snapshot).not.toMatch(/TEAM_ONLY_DISPATCH|队长手册|队长编排参考/u);
      expect(JSON.stringify(events)).not.toContain("TEAM_ONLY_DISPATCH");
      const plan = planWorkspaceRun(input, { toolExecutionHooks: {} });
      const assembly = plan.build({
        runtime: runtime.describe(),
        requestUserInput: () => {
          throw new Error("Unexpected question");
        },
        parentSignal: new AbortController().signal
      } as unknown as Parameters<typeof plan.build>[0]);
      const loader = toolByName(assembly.tools, "load_skill");
      for (const name of [
        teamEntry.id,
        teamEntry.title,
        teamReference.id,
        teamReference.title
      ])
        expect(resultText(await loader.execute("load", { name }))).not.toMatch(
          /TEAM_ONLY_DISPATCH/u
        );
      const restored = await plan.contextPolicy?.rehydrate?.(
        {
          ...emptyContextRefs(),
          skills: [teamEntry.title, teamReference.title, entry.title]
        },
        1_500
      );
      expect(restored).toContain(entry.content);
      expect(restored).not.toMatch(/TEAM_ONLY_DISPATCH/u);
    }
  );

  it.each(["unbound", "script"] as const)(
    "loads before the first %s model turn even when the model only returns prose",
    async (kind) => {
      const runtime = new PiAgentRuntimeAdapter({
        tokensPerSecond: 0,
        evaluationMode: true
      });
      const workspaceContext =
        kind === "script"
          ? {
              scriptWorkspace: {
                ...shortWorkspace("draft"),
                activeAgentId: "script" as const
              }
            }
          : {};
      const profile =
        kind === "script"
          ? { scriptAgentProfile: DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES[0]! }
          : {};
      const events = await collect(runtime, {
        runId: "selected-run",
        sessionId: "selected-session",
        prompt: "写一段正文",
        ...profile,
        workspaceContext: {
          ...workspaceContext,
          attachedSkills: [
            entry,
            {
              ...entry,
              id: `${entry.id}:ref:case`,
              content: "UNREAD_REFERENCE"
            }
          ]
        }
      });
      const loaded = events.filter(
        (event) => event.type === "agent.tool_completed"
      );
      expect(loaded).toHaveLength(1);
      expect(loaded[0]).toMatchObject({
        payload: { toolName: "load_skill", isError: false }
      });
      expect(events.indexOf(loaded[0]!)).toBeLessThan(
        events.findIndex((event) => event.type === "agent.turn_started")
      );
      expect(JSON.stringify(loaded)).not.toContain(entry.content);
      const snapshot = events.find(
        (event) => event.type === "agent.evaluation_snapshot"
      );
      expect(JSON.stringify(snapshot)).toContain(entry.content);
      expect(JSON.stringify(snapshot)).not.toContain("UNREAD_REFERENCE");
      expect(events.at(-1)?.type).not.toBe("agent.error");
      expect(events.some((event) => event.type === "agent.completed")).toBe(
        true
      );

      const next = await collect(runtime, {
        runId: "next-run",
        sessionId: "selected-session",
        prompt: "继续",
        ...profile,
        workspaceContext: { ...workspaceContext, attachedSkills: [] }
      });
      expect(next.some((event) => event.type === "agent.tool_completed")).toBe(
        false
      );
      const nextSnapshot = next.find(
        (event) => event.type === "agent.evaluation_snapshot"
      );
      expect(JSON.stringify(nextSnapshot)).not.toContain(entry.content);
    }
  );

  it("stops before a model request when a selected entry has no instructions", async () => {
    const events = await collect(
      new PiAgentRuntimeAdapter({ tokensPerSecond: 0 }),
      {
        runId: "empty-run",
        sessionId: "empty-session",
        prompt: "继续写",
        workspaceContext: { attachedSkills: [{ ...entry, content: "" }] }
      }
    );
    expect(events.some((event) => event.type === "agent.turn_started")).toBe(
      false
    );
    expect(events.some((event) => event.type === "agent.completed")).toBe(
      false
    );
    expect(events.at(-1)).toMatchObject({
      type: "agent.error",
      payload: { code: "pi_agent.preparation_failed" }
    });
    expect(
      events.find((event) => event.type === "agent.tool_completed")
    ).toMatchObject({ payload: { isError: true } });
  });
});

describe("relevant authorized reference preloading", () => {
  const reference = (id: string, title: string, content = `PRIVATE_${id}`) => ({
    ...entry,
    id: `${entry.id}:ref:${id}`,
    title,
    description: "参考方法",
    content
  });
  it.each([
    { categories: ["玄幻"], prompt: "继续", wanted: "玄幻卡" },
    { categories: ["都市"], prompt: "强化黄金三章", wanted: "黄金三章卡" },
    { categories: ["都市"], prompt: "请去AI味", wanted: "去AI味卡" }
  ])(
    "preloads $wanted before the model sees turn one",
    async ({ categories, prompt, wanted }) => {
      const cards = [
        reference("fantasy", "玄幻卡"),
        reference("opening", "黄金三章卡"),
        reference("style", "去AI味卡"),
        reference("other", "末世生存卡")
      ];
      const events = await collect(
        new PiAgentRuntimeAdapter({ tokensPerSecond: 0, evaluationMode: true }),
        {
          runId: "ref-run",
          sessionId: "ref-session",
          prompt,
          scriptAgentProfile: DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES[0]!,
          workspaceContext: {
            scriptWorkspace: {
              ...shortWorkspace("draft"),
              categories,
              activeAgentId: "script"
            },
            attachedSkills: [entry, ...cards]
          }
        }
      );
      const loaded = events.filter(
        (event) => event.type === "agent.tool_completed"
      );
      expect(loaded).toHaveLength(2);
      expect(events.indexOf(loaded[1]!)).toBeLessThan(
        events.findIndex((event) => event.type === "agent.turn_started")
      );
      const snapshot = JSON.stringify(
        events.find((event) => event.type === "agent.evaluation_snapshot")
      );
      for (const card of cards)
        expect(snapshot.includes(card.content)).toBe(card.title === wanted);
      expect(JSON.stringify(loaded)).not.toContain("PRIVATE_");
    }
  );
  it("excludes external plot exemplars from authorized child skill context", () => {
    const exemplarEntry = {
      ...entry,
      id: "cloud:maomao-webnovel-exemplars",
      title: "云端技能 · 番茄标杆样章库",
      content: "EXEMPLAR_ENTRY"
    };
    const exemplar = {
      ...exemplarEntry,
      id: `${exemplarEntry.id}:ref:exemplar-history-prodigal.md`,
      title: "历史败家子标杆样章",
      description: "历史题材情绪节奏",
      content: "FULL_MATCHED_EXEMPLAR_BODY"
    };
    const short = shortWorkspace("draft");
    short.categories = ["历史"];
    const run: AgentRunInput = {
      runId: "child-exemplar-run",
      sessionId: "child-exemplar-session",
      prompt: "写第4章",
      workspaceContext: {
        shortWorkspace: short,
        attachedSkills: [entry, exemplarEntry, exemplar]
      }
    };
    const methods = selectedSkillMethods(run);
    expect(methods).not.toContain("自动匹配的题材标杆样章与情节模板");
    expect(methods).not.toContain("FULL_MATCHED_EXEMPLAR_BODY");
  });
});
