import type { AgentTool } from "@earendil-works/pi-agent-core";
import {
  CATALOG_PROJECT_MAX_CONTENT_ITEMS,
  SHORT_WORKSPACE_FILE_MAX_CHARACTERS,
  createShortWorkspaceContentRevision
} from "@maomaoxiezuo/contracts";
import { Type } from "typebox";
import { defineTool } from "./schema";
import { textResult, type BuildWritingWorkspaceToolsInput } from "./shared";

const READ_LIMIT = 50_000;

type ReadEvidence = { content: string; revision: string };

function requirePlotList(input: BuildWritingWorkspaceToolsInput) {
  const structure = input.workspace.plotStructure;
  if (structure.format !== "list") {
    throw new Error(
      input.promptLocale === "en-US"
        ? "This work still uses the legacy plot text document. Upgrade it to a plot-card list before using plot-card tools."
        : "当前作品仍使用旧剧情文本。请先升级为剧情卡列表，再使用剧情卡工具。"
    );
  }
  return structure;
}

function itemInCurrentIndex(
  input: BuildWritingWorkspaceToolsInput,
  index: Awaited<
    ReturnType<
      NonNullable<BuildWritingWorkspaceToolsInput["writingReader"]>["index"]
    >
  >,
  itemId: string
) {
  if (index.plotStructure.format !== "list") return undefined;
  return index.plotStructure.items.find(({ id }) => id === itemId);
}

function workspaceId(input: BuildWritingWorkspaceToolsInput): string {
  return input.workspace.id;
}

export function buildPlotCardTools(
  input: BuildWritingWorkspaceToolsInput
): AgentTool[] {
  const evidence = new Map<string, ReadEvidence>();
  let pendingSequence = 0;
  const contentSchema = Type.String({
    maxLength: SHORT_WORKSPACE_FILE_MAX_CHARACTERS,
    description:
      input.promptLocale === "en-US"
        ? "Final content for this one plot card only."
        : "仅填写这一张剧情卡的正式内容。"
  });
  const cardIdSchema = Type.String({
    minLength: 1,
    maxLength: 512,
    description:
      input.promptLocale === "en-US"
        ? "Stable plot-card id copied from the workspace directory."
        : "从作品目录中原样复制的稳定剧情卡 id。"
  });

  const create = defineTool({
    name: "create_plot_card",
    label: input.promptLocale === "en-US" ? "Create plot card" : "创建剧情卡",
    description:
      input.promptLocale === "en-US"
        ? "Propose one independent plot card in the current short-fiction or screenplay. This is a Diff/write-approval proposal; the card is not saved until the user approves it and Core confirms the write."
        : "为当前短篇或剧本提议一张独立剧情卡。该操作会生成 Diff 审批提案；必须经用户审批并由 Core 确认写入后才算落盘。",
    parameters: Type.Object(
      {
        title: Type.String({ minLength: 1, maxLength: 240 }),
        content: contentSchema,
        summary: Type.String({ minLength: 1, maxLength: 1_000 })
      },
      { additionalProperties: false }
    ),
    executionMode: "sequential",
    execute: async (_toolCallId, params) => {
      const plotList = requirePlotList(input);
      const title = params.title.trim();
      if (!title) throw new Error("剧情卡标题不能为空。");
      if (plotList.items.length >= CATALOG_PROJECT_MAX_CONTENT_ITEMS)
        throw new Error("当前作品已达到剧情卡数量上限。");
      if (
        plotList.items.some(
          (item) => item.title.toLocaleLowerCase() === title.toLocaleLowerCase()
        )
      )
        throw new Error("已存在同名剧情卡。");
      pendingSequence += 1;
      const provisionalItemId = `plot_${Date.now().toString(36)}_${pendingSequence}`;
      const baseRevision = createShortWorkspaceContentRevision(
        JSON.stringify(plotList)
      );
      return textResult(
        input.promptLocale === "en-US"
          ? `Proposed plot card “${title}” (${provisionalItemId}); wait for the approval and Core receipt before claiming it is saved.`
          : `已形成剧情卡《${title}》（${provisionalItemId}）提案；须等待用户审批及 Core 回执后才能称为已保存。`,
        {
          kind: "workspace-plot-card-structure-mutation",
          workspaceId: workspaceId(input),
          stageId: "plot_design",
          mutation: {
            type: "createItem",
            title,
            provisionalItemId,
            initialContent: params.content
          },
          baseRevision,
          summary: params.summary.trim()
        }
      );
    }
  });

  const read = defineTool({
    name: "read_plot_card",
    label: input.promptLocale === "en-US" ? "Read plot card" : "读取剧情卡",
    description:
      input.promptLocale === "en-US"
        ? "Read a saved independent plot card from Core. Full reads authorize an update; partial reads do not."
        : "从 Core 读取一张已保存的独立剧情卡。只有完整读取后才可更新；分段读取不授予更新权限。",
    parameters: Type.Object(
      {
        item_id: cardIdSchema,
        offset: Type.Optional(Type.Integer({ minimum: 0 })),
        limit: Type.Optional(Type.Integer({ minimum: 1, maximum: READ_LIMIT }))
      },
      { additionalProperties: false }
    ),
    execute: async (_toolCallId, params, signal) => {
      const reader = input.writingReader;
      if (!reader) throw new Error("Core 剧情卡读取桥当前不可用。");
      const index = await reader.index(undefined, signal);
      const item = itemInCurrentIndex(input, index, params.item_id);
      if (!item) throw new Error("该剧情卡不属于当前作品或已经删除。");
      const file = await reader.file(
        item.id,
        {
          ...(params.offset !== undefined ? { offset: params.offset } : {}),
          ...(params.limit !== undefined ? { limit: params.limit } : {})
        },
        signal
      );
      if (
        params.offset === undefined &&
        params.limit === undefined &&
        file.length <= READ_LIMIT
      ) {
        evidence.set(item.id, {
          content: file.content,
          revision: file.revision
        });
      }
      return textResult(
        [
          `【${item.title} · ${item.id}】`,
          `revision=${file.revision}`,
          `length=${file.length}`,
          file.content
        ].join("\n")
      );
    }
  });

  const update = defineTool({
    name: "update_plot_card",
    label: input.promptLocale === "en-US" ? "Update plot card" : "更新剧情卡",
    description:
      input.promptLocale === "en-US"
        ? "Propose a full replacement of one plot card after read_plot_card completed a full read in this run. The change remains a Diff/write-approval proposal until the user approves it and Core confirms the write."
        : "仅在本轮完整调用 read_plot_card 后，提议替换该剧情卡正文。变更仍须经过 Diff 审批和 Core 实际回执。",
    parameters: Type.Object(
      {
        item_id: cardIdSchema,
        content: contentSchema,
        summary: Type.String({ minLength: 1, maxLength: 1_000 })
      },
      { additionalProperties: false }
    ),
    executionMode: "sequential",
    execute: async (_toolCallId, params) => {
      const reader = input.writingReader;
      if (!reader) throw new Error("Core 剧情卡读取桥当前不可用。");
      const previous = evidence.get(params.item_id);
      if (!previous)
        throw new Error("请先在本轮完整读取目标剧情卡，再提出更新。");
      const index = await reader.index();
      const item = itemInCurrentIndex(input, index, params.item_id);
      if (!item) throw new Error("该剧情卡不属于当前作品或已经删除。");
      const current = await reader.file(item.id);
      if (
        current.revision !== previous.revision ||
        current.content !== previous.content
      )
        throw new Error("剧情卡在读取后已发生变化，请重新读取再更新。");
      return textResult(
        input.promptLocale === "en-US"
          ? `Proposed update to plot card “${item.title}” (${item.id}); wait for approval and the Core receipt.`
          : `已形成剧情卡《${item.title}》更新提案；须等待审批和 Core 回执。`,
        {
          kind: "workspace-plot-card-file-mutation",
          workspaceId: workspaceId(input),
          stageId: "plot_design",
          documentId: item.id,
          itemId: item.id,
          text: params.content,
          baseRevision: current.revision,
          summary: params.summary.trim()
        }
      );
    }
  });

  return [create, read, update];
}
