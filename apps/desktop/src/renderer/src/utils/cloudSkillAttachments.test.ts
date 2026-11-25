import { afterEach, describe, expect, it, vi } from "vitest";
import type { CloudSkillRuntimeSkill } from "@maomaoxiezuo/contracts/renderer";
import {
  cloudSkillIdsForBook,
  loadMaomaoCloudSkillAttachments,
  mergeCloudSkillAttachments
} from "./cloudSkillAttachments";

const cloud: CloudSkillRuntimeSkill = {
  id: "cloud:test-skill",
  skillId: "test-skill",
  version: "1.0.0",
  title: "云端技能 · 叙事节奏",
  description: "检查节奏",
  content: "规则正文",
  source: "attached-skill",
  kind: "other"
};
afterEach(() => vi.unstubAllGlobals());
describe("cloud skills in writing messages", () => {
  it("merges explicit book references by read scope with conversation choices and removes duplicates", () => {
    expect(
      cloudSkillIdsForBook(
        {
          general: ["cloud:general", "local-skill", "cloud:bad/path"],
          plot: ["cloud:plot"],
          style: ["cloud:style", "cloud:general"],
          other: []
        },
        ["extra", "general"],
        ["general", "style"]
      )
    ).toEqual(["general", "style", "extra"]);
  });
  it("does not prepare any skill until the user selects one", async () => {
    const loadRuntimeSkills = vi.fn();
    vi.stubGlobal("window", {
      maomaoxiezuo: { maomaoCloudSkills: { loadRuntimeSkills } }
    });
    expect(await loadMaomaoCloudSkillAttachments()).toEqual([]);
    expect(loadRuntimeSkills).not.toHaveBeenCalled();
  });

  it("keeps only explicitly selected skills from discovery", async () => {
    const other = { ...cloud, id: "cloud:other", skillId: "other" };
    const loadRuntimeSkills = vi
      .fn()
      .mockResolvedValue({ skills: [cloud, other], notices: [] });
    vi.stubGlobal("window", {
      maomaoxiezuo: { maomaoCloudSkills: { loadRuntimeSkills } }
    });
    const result = await loadMaomaoCloudSkillAttachments(undefined, [
      cloud.skillId
    ]);
    expect(loadRuntimeSkills).toHaveBeenCalledWith({
      skillIds: [cloud.skillId]
    });
    expect(result.map((skill) => skill.id)).toEqual([cloud.id]);
  });

  it("excludes local skill instructions from the runtime selection", async () => {
    vi.stubGlobal("window", {
      maomaoxiezuo: {
        maomaoCloudSkills: {
          loadRuntimeSkills: vi
            .fn()
            .mockResolvedValue({ skills: [cloud], notices: [] })
        }
      }
    });
    const local = {
      ...cloud,
      id: "local-method",
      title: "本地技能",
      content: "原有规则"
    };
    const result = mergeCloudSkillAttachments(
      [local],
      await loadMaomaoCloudSkillAttachments(undefined, ["test-skill"])
    );
    expect(result).toEqual([{ ...cloud, content: "" }]);
    expect(JSON.stringify(result[0])).not.toContain("规则正文");
  });

  it("stops an explicit selection instead of continuing without its instructions", async () => {
    const warning = vi.fn();
    vi.stubGlobal("window", {
      maomaoxiezuo: {
        maomaoCloudSkills: {
          loadRuntimeSkills: vi.fn().mockRejectedValue(new Error("HTTP 403"))
        }
      }
    });
    await expect(
      loadMaomaoCloudSkillAttachments(warning, ["test-skill"])
    ).rejects.toThrow("本轮已停止");
    expect(warning).not.toHaveBeenCalled();
  });

  it("rejects missing selected entries even when the cloud responds successfully", async () => {
    vi.stubGlobal("window", {
      maomaoxiezuo: {
        maomaoCloudSkills: {
          loadRuntimeSkills: vi
            .fn()
            .mockResolvedValue({ skills: [cloud], notices: [] })
        }
      }
    });
    await expect(
      loadMaomaoCloudSkillAttachments(undefined, ["test-skill", "missing"])
    ).rejects.toThrow("本轮已停止");
    vi.stubGlobal("window", {});
    await expect(
      loadMaomaoCloudSkillAttachments(undefined, ["test-skill"])
    ).rejects.toThrow("本轮已停止");
  });

  it("reports partial preparation and attachment capacity limits", async () => {
    const warning = vi.fn();
    const resourceLimitNotice =
      "Cloud skill resource limit reached; 6 resources were omitted";
    vi.stubGlobal("window", {
      maomaoxiezuo: {
        maomaoCloudSkills: {
          loadRuntimeSkills: vi.fn().mockResolvedValue({
            skills: [cloud],
            notices: [resourceLimitNotice]
          })
        }
      }
    });
    const skills = await loadMaomaoCloudSkillAttachments(warning, [
      "test-skill"
    ]);
    expect(skills).toEqual([{ ...cloud, content: "" }]);
    expect(warning).toHaveBeenCalledOnce();
    expect(warning.mock.calls[0]![0]).toContain("云端技能加载提示");
    expect(warning.mock.calls[0]![0]).toContain("（1）");
    expect(warning.mock.calls[0]![0]).toContain(resourceLimitNotice);
    expect(warning.mock.calls[0]![0]).not.toContain("不可用");
    const local = Array.from({ length: 64 }, (_, index) => ({
      ...cloud,
      id: "local-" + index
    }));
    expect(mergeCloudSkillAttachments(local, skills, warning)).toEqual(skills);
    const many = Array.from({ length: 65 }, (_, index) => ({
      ...cloud,
      id: "cloud:skill-" + index
    }));
    expect(mergeCloudSkillAttachments([], many, warning)).toHaveLength(64);
    expect(warning).toHaveBeenCalledTimes(2);
  });
});
