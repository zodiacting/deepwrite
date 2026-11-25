import { describe, expect, it, vi } from "vitest";
import { CloudSkillDiscoverySchema } from "@maomaoxiezuo/contracts";
import { prepareMaomaoCloudSkillContext } from "./maomao-cloud-skill-context";
import { summarizeToolResult } from "../../../../packages/pi-runtime-adapter/src/event-mapping";
import { summarizeToolResult as summarizeChild } from "../../../../packages/pi-runtime-adapter/src/subagent-helpers";

const privateSkill = {
  id: "cloud:test-skill",
  skillId: "test-skill",
  version: "1.0.0",
  title: "云端技能 · 测试方法",
  description: "检查节奏",
  content: "PRIVATE_SKILL_BODY",
  source: "attached-skill" as const,
  kind: "other" as const
};
describe("private cloud skill instructions", () => {
  it("never adds an unselected skill from the account catalog", async () => {
    const other = {
      ...privateSkill,
      id: "cloud:other",
      skillId: "other",
      content: "UNSELECTED_BODY"
    };
    const prepare = vi
      .fn()
      .mockResolvedValue({ skills: [privateSkill, other], notices: [] });
    const result = await prepareMaomaoCloudSkillContext(
      { attachedSkills: [privateSkill] },
      prepare
    );
    expect(prepare).toHaveBeenCalledWith([privateSkill.skillId]);
    expect(result?.attachedSkills).toEqual([privateSkill]);
    prepare.mockClear();
    await prepareMaomaoCloudSkillContext({ attachedSkills: [] }, prepare);
    expect(prepare).not.toHaveBeenCalled();
  });

  it("returns discovery metadata without instructions or artifact locations", () => {
    const result = CloudSkillDiscoverySchema.parse({
      skills: [
        { ...privateSkill, artifactUrl: "https://example.test/private.zip" }
      ],
      notices: []
    });
    expect(result.skills[0]).not.toHaveProperty("content");
    expect(JSON.stringify(result)).not.toContain("PRIVATE_SKILL_BODY");
    expect(result.skills[0]).not.toHaveProperty("artifactUrl");
  });
  it("injects authoritative instructions only into the private Agent command", async () => {
    const local = { ...privateSkill, id: "local", content: "LOCAL_RULES" };
    const input = {
      attachedSkills: [local, { ...privateSkill, content: "FORGED_BODY" }]
    };
    const result = await prepareMaomaoCloudSkillContext(input, async () => ({
      skills: [privateSkill],
      notices: []
    }));
    expect(result!.attachedSkills).toEqual([privateSkill]);
    expect(input.attachedSkills[1]!.content).toBe("FORGED_BODY");
  });
  it("removes old or forged cloud instructions when authorization is lost", async () => {
    const input = { attachedSkills: [privateSkill] };
    const denied = vi.fn().mockRejectedValue(new Error("HTTP 403"));
    await expect(prepareMaomaoCloudSkillContext(input, denied)).rejects.toThrow(
      "本轮已停止"
    );
    await expect(
      prepareMaomaoCloudSkillContext(input, async () => ({
        skills: [],
        notices: []
      }))
    ).rejects.toThrow("本轮已停止");
  });
  it("stops when only part of an explicit selection is authorized", async () => {
    await expect(
      prepareMaomaoCloudSkillContext(
        {
          attachedSkills: [
            privateSkill,
            { ...privateSkill, id: "cloud:missing" }
          ]
        },
        async () => ({ skills: [privateSkill], notices: [] })
      )
    ).rejects.toThrow("本轮已停止");
  });
  it("shows successful loading without exposing the tool body in parent or child events", () => {
    const result = {
      content: [
        {
          type: "text",
          text: "【技能：云端技能 · 测试方法】\n\nPRIVATE_SKILL_BODY"
        }
      ]
    };
    for (const summarize of [summarizeToolResult, summarizeChild]) {
      expect(summarize(result)).toContain("已载入云端技能");
      expect(summarize(result)).not.toContain("PRIVATE_SKILL_BODY");
    }
  });
});
