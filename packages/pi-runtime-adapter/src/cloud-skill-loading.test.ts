import { describe, expect, it } from "vitest";
import {
  DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES,
  estimateTextTokens,
  type WorkspaceRuntimeContext
} from "@maomaoxiezuo/contracts";
import { buildRuntimeUserPrompt } from "./prompts";
import { PiAgentRuntimeAdapter } from "./adapter";
import { buildAttachedSkillTool } from "./resolve-attached-skill";
import type { AgentRuntimeEvent } from "./runtime-types";
import {
  buildShortWorkspaceTools,
  buildScriptWorkspaceTools
} from "./short-agent-tools";
import { buildLongWorkspaceTools } from "./long-agent-tools";
import { buildLibraryAgentTools } from "./library-agent-tools";
import { rehydrateWorkspaceContext } from "./workspace-context-recovery";
import { emptyContextRefs, type ContextTaskKind } from "./kernel/context";
import type { AgentRunInput } from "./runtime-types";
import {
  profile as longProfile,
  workspace as longWorkspace
} from "./long-agent-tools.test-support";
import {
  profile as libraryProfile,
  materialWorkspace,
  skillWorkspace
} from "./library-agent-tools/test-fixtures";
import {
  shortProfile,
  shortWorkspace,
  resultText,
  toolByName
} from "./short-agent-tools.test-support";

const cloudSkill = {
  id: "cloud:story-rhythm",
  title: "云端技能 · 叙事节奏",
  description: "检查场景节奏和悬念",
  kind: "other" as const,
  source: "attached-skill" as const,
  content:
    "先检查场景目标。\n\n【技能附带参考：references/example.md】\n参考案例正文。"
};
const localSkill = {
  ...cloudSkill,
  id: "local-method",
  title: "受限本地方法",
  content: "受限本地正文"
};
const attachments: WorkspaceRuntimeContext = {
  attachedSkills: [cloudSkill, localSkill]
};
const run = {
  sessionId: "cloud-test",
  runId: "cloud-test",
  prompt: "使用叙事节奏检查"
};

describe("cloud skill discovery and invocation", () => {
  it("sends a short unbound conversation without preloading the entire cloud library", async () => {
    const entries = Array.from({ length: 9 }, (_, index) => ({
      ...cloudSkill,
      id: `cloud:test-method-${index}`,
      title: `云端技能 · 方法 ${index}`,
      content: `SELECTED_METHOD_${index}`
    }));
    const skills = [
      ...entries,
      ...entries.map((entry, index) => ({
        ...entry,
        id: `${entry.id}:ref:example`,
        content: `PRIVATE_REFERENCE_${index}\n${"方法参考".repeat(8_000)}`
      }))
    ];
    const input: AgentRunInput = {
      ...run,
      prompt: "输入测试".repeat(450),
      thinkingLevel: "off",
      workspaceContext: { attachedSkills: [...skills, localSkill] },
      contextCompactionSettings: { enabled: true, budgetTokens: 160_000 }
    };
    expect(
      estimateTextTokens(skills.map((skill) => skill.content).join("\n"))
    ).toBeGreaterThan(200_000);
    const prompt = buildRuntimeUserPrompt(input);
    expect(estimateTextTokens(prompt)).toBeLessThan(5_000);
    expect(prompt).toContain(input.prompt);
    expect(prompt).toContain(localSkill.content);
    expect(prompt).toContain(skills[0]!.id);
    expect(prompt).toContain(cloudSkill.description);
    expect(prompt).not.toContain("SELECTED_METHOD_");
    expect(prompt).not.toContain("PRIVATE_REFERENCE_");

    const events: AgentRuntimeEvent[] = [];
    const runtime = new PiAgentRuntimeAdapter({
      tokensPerSecond: 0,
      evaluationMode: true
    });
    for await (const event of runtime.start(input)) events.push(event);
    expect(events.filter((event) => event.type === "agent.error")).toEqual([]);
    expect(events.some((event) => event.type === "agent.completed")).toBe(true);
    const snapshot = events.find(
      (event) => event.type === "agent.evaluation_snapshot"
    );
    expect(JSON.stringify(snapshot)).toContain("load_skill");
    expect(JSON.stringify(snapshot)).toContain("SELECTED_METHOD_0");
    expect(JSON.stringify(snapshot)).not.toContain("PRIVATE_REFERENCE_");
    expect(
      events.filter(
        (event) =>
          event.type === "agent.tool_completed" &&
          event.payload.toolName === "load_skill"
      )
    ).toHaveLength(9);
  });

  it("loads only the requested cloud method in an unbound conversation", async () => {
    const other = {
      ...cloudSkill,
      id: "cloud:other",
      title: "其它方法",
      content: "OTHER_PRIVATE_BODY"
    };
    const load = buildAttachedSkillTool([cloudSkill, other]);
    const result = resultText(
      await load.execute("cloud", { name: cloudSkill.id })
    );
    expect(result).toContain(cloudSkill.content);
    expect(result).not.toContain(other.content);
    expect(
      resultText(await load.execute("unknown", { name: "cloud:removed" }))
    ).not.toContain(cloudSkill.content);
  });

  it.each(["short", "script", "long", "material", "skill"] as const)(
    "recovers the current cloud skill after compaction in %s and drops removed skills",
    async (kind) => {
      const input: AgentRunInput = {
        ...run,
        workspaceContext: attachments,
        ...(kind === "long"
          ? { longAgentProfile: longProfile("long") }
          : kind === "short"
            ? { agentProfile: shortProfile() }
            : kind === "script"
              ? {
                  scriptAgentProfile:
                    DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES[0]!
                }
              : { libraryAgentProfile: libraryProfile(kind) })
      };
      const task: ContextTaskKind =
        kind === "short"
          ? "short-plot"
          : kind === "material" || kind === "skill"
            ? `library-${kind}`
            : kind;
      const refs = { ...emptyContextRefs(), skills: [cloudSkill.title] };
      expect(
        await rehydrateWorkspaceContext(input, task, refs, 1000)
      ).toContain(cloudSkill.content);
      expect(
        await rehydrateWorkspaceContext(
          { ...input, workspaceContext: { attachedSkills: [] } },
          task,
          refs,
          1000
        )
      ).toBeUndefined();
    }
  );

  it.each(["short", "script"] as const)(
    "loads the cloud body in %s while retaining local access rules",
    async (kind) => {
      const workspace = shortWorkspace("draft");
      const writingProfile = structuredClone(shortProfile());
      const scriptProfile = structuredClone(
        DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES[0]!
      );
      writingProfile.readAccess.skill = [];
      scriptProfile.readAccess.skill = [];
      const tools =
        kind === "short"
          ? buildShortWorkspaceTools({
              workspace,
              profile: writingProfile,
              ...attachments
            })
          : buildScriptWorkspaceTools({
              workspace: { ...workspace, activeAgentId: "script" },
              profile: scriptProfile,
              ...attachments
            });
      const prompt = buildRuntimeUserPrompt({
        ...run,
        ...(kind === "short"
          ? {
              agentProfile: writingProfile,
              workspaceContext: { ...attachments, shortWorkspace: workspace }
            }
          : {
              scriptAgentProfile: scriptProfile,
              workspaceContext: {
                ...attachments,
                scriptWorkspace: {
                  ...workspace,
                  activeAgentId: "script" as const
                }
              }
            })
      });
      expect(prompt).toContain(cloudSkill.description);
      expect(prompt).toContain(cloudSkill.id);
      expect(prompt).not.toContain(cloudSkill.content);
      expect(prompt).not.toContain(localSkill.title);
      const load = toolByName(tools, "load_skill");
      expect(
        resultText(await load.execute("cloud", { name: cloudSkill.id }))
      ).toContain(cloudSkill.content);
      expect(
        resultText(await load.execute("local", { name: localSkill.title }))
      ).not.toContain(localSkill.content);
    }
  );

  it("loads the cloud body in long writing with no local skill kinds granted", async () => {
    const workspace = longWorkspace("long", "plot_design");
    const profile = longProfile("long");
    profile.readAccess.skillKinds = [];
    const tools = buildLongWorkspaceTools({
      ...run,
      workspace,
      profile,
      ...attachments
    });
    const prompt = buildRuntimeUserPrompt({
      ...run,
      longAgentProfile: profile,
      workspaceContext: { ...attachments, longWorkspace: workspace }
    });
    expect(prompt).toContain(cloudSkill.description);
    expect(prompt).not.toContain(localSkill.title);
    const load = toolByName(tools, "load_skill");
    expect(
      resultText(await load.execute("cloud", { name: cloudSkill.title }))
    ).toContain(cloudSkill.content);
    expect(
      resultText(await load.execute("local", { name: localSkill.title }))
    ).not.toContain(localSkill.content);
  });

  it.each(["material", "skill"] as const)(
    "loads the cloud body in the %s library independently of configured local names",
    async (domain) => {
      const workspace =
        domain === "material" ? materialWorkspace() : skillWorkspace();
      const profile = structuredClone(libraryProfile(domain));
      profile.readAccess.skills = [];
      const tools = buildLibraryAgentTools({
        workspace,
        profile,
        ...attachments
      });
      const prompt = buildRuntimeUserPrompt({
        ...run,
        libraryAgentProfile: profile,
        workspaceContext: { ...attachments, libraryWorkspace: workspace }
      });
      expect(prompt).toContain(cloudSkill.description);
      expect(prompt).toContain(cloudSkill.id);
      expect(prompt).not.toContain(cloudSkill.content);
      const load = toolByName(tools, "load_skill");
      expect(
        resultText(await load.execute("cloud", { name: cloudSkill.id }))
      ).toContain(cloudSkill.content);
      expect(
        resultText(await load.execute("local", { name: localSkill.title }))
      ).not.toContain(localSkill.content);
    }
  );
});
