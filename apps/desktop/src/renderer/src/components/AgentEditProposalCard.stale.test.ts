import { createPinia } from "pinia";
import { createSSRApp, h } from "vue";
import { renderToString } from "vue/server-renderer";
import { describe, expect, it } from "vitest";
import type { AgentEditProposal } from "../types/conversation";
import AgentEditProposalCard from "./AgentEditProposalCard.vue";

function proposal(patch: Partial<AgentEditProposal> = {}): AgentEditProposal {
  return {
    id: "proposal_one",
    runId: "run_one",
    workspaceId: "short_book",
    stageId: "draft",
    documentId: "document_one",
    title: "第一节",
    summary: "校对第一节",
    status: "pending",
    approvalMode: "request-approval",
    baseRevision: "v1:3:00000001",
    proposedRevision: "v1:3:00000002",
    proposedText: "校对稿",
    toolCallIds: ["tool_one"],
    additions: 1,
    deletions: 1,
    hunks: [],
    createdAt: "2026-10-19T01:00:00.000Z",
    updatedAt: "2026-10-19T01:00:00.000Z",
    ...patch
  };
}

async function render(
  value: AgentEditProposal,
  messageStatus: "streaming" | "completed" | "stopped" | "error" = "completed",
  variant: "card" | "row" = "card"
): Promise<string> {
  const app = createSSRApp({
    render: () =>
      h(AgentEditProposalCard, {
        proposal: value,
        messageStatus,
        allowLiveEditReview: true,
        variant
      })
  });
  app.use(createPinia());
  return await renderToString(app);
}

const staleBase = {
  detectedAt: "2026-10-19T01:00:05.000Z",
  currentRevision: "v1:9:00000003"
};

describe("AgentEditProposalCard after the user edited its target", () => {
  it.each(["completed", "stopped", "error"] as const)(
    "offers review actions for an automatic proposal left pending after a %s run",
    async (messageStatus) => {
      const html = await render(
        proposal({ approvalMode: "auto-approve" }),
        messageStatus
      );
      expect(html).toContain("接受并保存");
      expect(html).toContain("拒绝");
    }
  );

  it("keeps review actions hidden while an ordinary automatic save is running", async () => {
    const html = await render(
      proposal({ approvalMode: "auto-approve" }),
      "streaming"
    );
    expect(html).not.toContain("接受并保存");
    expect(html).not.toContain(">拒绝<");
  });

  it("asks to keep the user's version or overwrite it, even mid-run", async () => {
    const html = await render(proposal({ staleBase }), "streaming");
    expect(html).toContain("你修改过");
    expect(html).toContain("智能体读取后你修改过这篇");
    expect(html).toContain("保留我的");
    expect(html).toContain("用智能体版本覆盖");
    expect(html).not.toContain("接受并保存");
  });

  it("explains long-form overwrites without promising an undo", async () => {
    const html = await render(
      proposal({
        stageId: "long-draft",
        longDraftTarget: {
          bookId: "longbook_one",
          batch: {
            updatedAt: "2026-10-19T01:00:00.000Z",
            operations: [],
            documentWrites: []
          },
          file: {
            chapterCardId: "chapter_one",
            chapterTitle: "第一章",
            fileId: "file_body",
            filePath: "chapters/0001/正文.md",
            operation: "edit",
            beforeText: "初稿",
            afterText: "校对稿"
          }
        },
        staleBase: {
          detectedAt: staleBase.detectedAt,
          currentSha256ByFileId: { file_body: "b".repeat(64) }
        }
      })
    );
    expect(html).toContain("智能体读取后这份内容已被修改");
    expect(html).not.toContain("之后可以撤销");
    expect(html).toContain("用智能体版本覆盖");
  });

  it("shows named destructive impacts in the author confirmation card", async () => {
    const html = await render(
      proposal({
        workspaceId: "longbook_one",
        stageId: "long-draft",
        longDraftTarget: {
          bookId: "longbook_one",
          batch: {
            updatedAt: "2026-10-19T01:00:00.000Z",
            operations: [],
            documentWrites: []
          },
          file: {
            chapterCardId: "chapter_two",
            chapterTitle: "第二章",
            fileId: "file_body",
            filePath: "chapters/0002/正文.md",
            operation: "edit",
            beforeText: "初稿",
            afterText: "校对稿"
          },
          expectedImpact: {
            impact: {
              createdEntityIds: [],
              updatedEntityIds: [],
              deletedEntityIds: ["chapter_two"],
              createdFileIds: [],
              deletedFileIds: [],
              documentWriteProposalIds: []
            },
            entityChanges: [
              {
                kind: "chapter-card",
                id: "chapter_two",
                action: "delete",
                before: { title: "第二章" },
                after: null
              }
            ],
            relationshipChanges: [],
            fileIntents: [],
            ledgerRecordEdits: []
          }
        }
      })
    );

    expect(html).toContain("确认影响并保存");
    expect(html).toContain("这次需要确认的具体影响");
    expect(html).toContain("删除章卡「第二章」");
    expect(html).toContain("普通关联由系统自动核对");
  });

  it("does not ask for a second impact confirmation for safe related updates", async () => {
    const html = await render(
      proposal({
        workspaceId: "longbook_one",
        stageId: "long-plot-design",
        longPlotDesignTarget: {
          bookId: "longbook_one",
          batch: {
            updatedAt: "2026-10-19T01:00:00.000Z",
            operations: [
              { type: "arc.update", id: "arc_one", patch: { title: "新标题" } }
            ],
            documentWrites: []
          },
          expectedImpact: {
            impact: {
              createdEntityIds: [],
              updatedEntityIds: ["arc_one"],
              deletedEntityIds: [],
              createdFileIds: [],
              deletedFileIds: [],
              documentWriteProposalIds: []
            },
            entityChanges: [
              {
                kind: "arc",
                id: "arc_one",
                action: "update",
                before: { title: "旧标题" },
                after: { title: "新标题" }
              }
            ],
            relationshipChanges: [],
            fileIntents: [],
            ledgerRecordEdits: []
          }
        }
      })
    );

    expect(html).toContain("接受并保存");
    expect(html).not.toContain("确认影响并保存");
  });

  it("shows the readable proposal first and leaves exact line changes collapsed", async () => {
    const html = await render(
      proposal({
        proposedText: "## 可读的完整拟稿\n\n主角在雨夜找到旧账本。",
        hunks: [
          {
            oldStart: 1,
            oldLines: 1,
            newStart: 1,
            newLines: 1,
            lines: [
              {
                type: "addition",
                text: "代码式差异行，仅供精确核对",
                newLineNumber: 1
              }
            ]
          }
        ]
      })
    );

    expect(html).toContain("阅读拟稿");
    expect(html).toContain("主角在雨夜找到旧账本");
    expect(html).toContain("查看差异");
    expect(html).not.toContain("代码式差异行，仅供精确核对");
  });

  it("keeps expanded file rows readable and folds their exact line diff", async () => {
    const html = await render(
      proposal({
        proposedText: "## 可读正文\n\n人物决定留下。",
        hunks: [
          {
            oldStart: 1,
            oldLines: 1,
            newStart: 1,
            newLines: 1,
            lines: [
              {
                type: "addition",
                text: "只用于精确差异查看",
                newLineNumber: 1
              }
            ]
          }
        ]
      }),
      "completed",
      "row"
    );

    expect(html).toContain("可读正文");
    expect(html).toContain("查看差异");
    expect(html).not.toContain("只用于精确差异查看");
  });

  it("keeps the ordinary review wording for an untouched target", async () => {
    const html = await render(proposal());
    expect(html).not.toContain("你修改过");
    expect(html).toContain("拒绝");
    expect(html).toContain("阅读拟稿");
    expect(html).toContain("校对稿");
  });
});
