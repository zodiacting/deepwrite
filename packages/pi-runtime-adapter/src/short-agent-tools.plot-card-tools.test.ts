import {
  WritingFileSchema,
  WritingIndexSchema,
  createShortWorkspaceContentRevision,
  type WritingIndex
} from "@maomaoxiezuo/contracts";
import { describe, expect, it, vi } from "vitest";
import {
  buildScriptWorkspaceTools,
  buildShortWorkspaceTools
} from "./short-agent-tools";
import {
  details,
  shortProfile,
  shortWorkspace,
  toolByName
} from "./short-agent-tools.test-support";
import { screenplayWorkspace, scriptAgentProfile } from "./index.test-support";

function indexWithPlotCards(
  items: Array<{ id: string; title: string; order: number }> = []
): WritingIndex {
  const workspace = shortWorkspace();
  return WritingIndexSchema.parse({
    mode: "index",
    title: workspace.title,
    overview: { id: "character_design", title: "人物设计" },
    characterStructure: { format: "text" },
    plotStructure: { format: "list", items },
    plotStages: workspace.plotStages.map(({ id, title, description }) => ({
      id,
      title,
      description
    })),
    sections: workspace.expertDraft.sections.map((section) => ({
      id: section.id,
      title: section.title,
      wordCountRequirement: section.wordCountRequirement,
      body: { id: section.body.documentId, title: section.body.title },
      characterState: {
        id: section.characterState.documentId,
        title: section.characterState.title
      }
    })),
    createdSections: [],
    counts: []
  });
}

function file(id: string, content: string) {
  return WritingFileSchema.parse({
    mode: "file",
    id,
    content,
    revision: createShortWorkspaceContentRevision(content),
    length: content.length,
    characters: content.replace(/\s/gu, "").length
  });
}

function toolsFor(
  workspaceType: "short" | "script",
  index: WritingIndex,
  fileContent = "完整剧情卡正文"
) {
  const writingReader = {
    runId: "plot-card-run",
    index: vi.fn(async () => index),
    file: vi.fn(async (id: string) => file(id, fileContent))
  };
  const tools =
    workspaceType === "short"
      ? buildShortWorkspaceTools({
          workspace: shortWorkspace(),
          profile: shortProfile(),
          writingReader,
          fusionSourceNodeIds: ["fusion-node-1"]
        })
      : buildScriptWorkspaceTools({
          workspace: {
            ...screenplayWorkspace(),
            plotStructure: { format: "list", items: [] }
          },
          profile: scriptAgentProfile(),
          writingReader,
          fusionSourceNodeIds: ["fusion-node-1"]
        });
  return { tools, writingReader };
}

describe.each(["short", "script"] as const)(
  "%s plot-card tools",
  (workspaceType) => {
    it("creates a Diff proposal with source provenance and Core-refreshed directory state", async () => {
      const index = indexWithPlotCards();
      const { tools, writingReader } = toolsFor(workspaceType, index);
      const result = await toolByName(tools, "create_plot_card").execute(
        "create",
        {
          title: "雨夜来信",
          content: "信封里藏着被涂改的车站编号。",
          summary: "建立第一条主线"
        }
      );

      expect(writingReader.index).toHaveBeenCalledOnce();
      expect(details(result)).toMatchObject({
        kind: "workspace-plot-card-structure-mutation",
        workspaceId:
          workspaceType === "short" ? "short-tool-test" : "script-runtime-test",
        stageId: "plot_design",
        mutation: {
          type: "createItem",
          title: "雨夜来信",
          initialContent: "信封里藏着被涂改的车站编号。"
        },
        fusionBook: {
          projectType: workspaceType,
          projectId:
            workspaceType === "short"
              ? "short-tool-test"
              : "script-runtime-test"
        },
        fusionSourceNodeIds: ["fusion-node-1"]
      });
    });

    it("rejects duplicates from the latest Core index, not the run-start snapshot", async () => {
      const { tools } = toolsFor(
        workspaceType,
        indexWithPlotCards([
          { id: "plot-existing", title: "雨夜来信", order: 1 }
        ])
      );

      await expect(
        toolByName(tools, "create_plot_card").execute("create-duplicate", {
          title: "雨夜来信",
          content: "正文",
          summary: "重复标题"
        })
      ).rejects.toThrow("已存在同名剧情卡");
    });

    it("requires a full read from the current work before proposing an update", async () => {
      const item = { id: "plot-existing", title: "雨夜来信", order: 1 };
      const { tools, writingReader } = toolsFor(
        workspaceType,
        indexWithPlotCards([item])
      );
      await toolByName(tools, "read_plot_card").execute("partial-read", {
        item_id: item.id,
        offset: 0,
        limit: 4
      });
      await expect(
        toolByName(tools, "update_plot_card").execute("blocked-update", {
          item_id: item.id,
          content: "替换正文",
          summary: "补全因果"
        })
      ).rejects.toThrow("请先在本轮完整读取目标剧情卡");
      expect(writingReader.file).toHaveBeenCalledWith(
        item.id,
        {
          offset: 0,
          limit: 4
        },
        undefined
      );
    });

    it("proposes a full-read update with revision and fusion provenance", async () => {
      const item = { id: "plot-existing", title: "雨夜来信", order: 1 };
      const { tools } = toolsFor(workspaceType, indexWithPlotCards([item]));
      await toolByName(tools, "read_plot_card").execute("full-read", {
        item_id: item.id
      });
      const result = await toolByName(tools, "update_plot_card").execute(
        "update",
        {
          item_id: item.id,
          content: "雨夜里寄来一封没有署名的信。",
          summary: "明确来信来源"
        }
      );

      expect(details(result)).toMatchObject({
        kind: "workspace-plot-card-file-mutation",
        workspaceId:
          workspaceType === "short" ? "short-tool-test" : "script-runtime-test",
        documentId: item.id,
        itemId: item.id,
        text: "雨夜里寄来一封没有署名的信。",
        fusionBook: {
          projectType: workspaceType,
          projectId:
            workspaceType === "short"
              ? "short-tool-test"
              : "script-runtime-test"
        },
        fusionSourceNodeIds: ["fusion-node-1"]
      });
    });

    it("rejects cards that are not registered in the current Core work", async () => {
      const { tools } = toolsFor(workspaceType, indexWithPlotCards());
      await expect(
        toolByName(tools, "read_plot_card").execute("foreign-read", {
          item_id: "another-book-plot-card"
        })
      ).rejects.toThrow("该剧情卡不属于当前作品或已经删除");
    });
  }
);

it("does not expose plot-card tools for a legacy text-format work", () => {
  const workspace = {
    ...shortWorkspace(),
    plotStructure: { format: "text" as const }
  };
  const tools = buildShortWorkspaceTools({
    workspace,
    profile: shortProfile()
  });
  expect(tools.map(({ name }) => name)).not.toContain("create_plot_card");
  expect(tools.map(({ name }) => name)).not.toContain("read_plot_card");
  expect(tools.map(({ name }) => name)).not.toContain("update_plot_card");
});
