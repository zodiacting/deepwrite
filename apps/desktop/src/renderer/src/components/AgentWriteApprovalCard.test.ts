// @vitest-environment deepwrite-renderer
import { createSSRApp, h, nextTick } from "vue";
import { createPinia } from "pinia";
import { renderToString } from "vue/server-renderer";
import { describe, expect, it, vi } from "vitest";
vi.mock("./MarkdownContent.vue", async () => {
  const { defineComponent, h } = await import("vue");
  return {
    default: defineComponent({
      props: { content: { type: String, required: true } },
      setup(props) {
        return () => h("div", { class: "markdown-content" }, props.content);
      }
    })
  };
});

import type { AgentEditProposal } from "../types/conversation";
import { buildAgentTextDiff } from "../utils/agentTextDiff";
import type { WriteApprovalItem } from "../composables/agent-conversation/write-approval";
import AgentWriteApprovalCard from "./AgentWriteApprovalCard.vue";
import {
  activate,
  bindingDescendants,
  bindingText,
  inputBinding,
  renderBindings,
  type BindingNode
} from "./bookBindings.test-support";

function proposal(patch: Partial<AgentEditProposal> = {}): AgentEditProposal {
  return {
    id: "proposal_one",
    runId: "run_one",
    workspaceId: "book_one",
    stageId: "plot_design",
    documentId: "plot_design",
    title: "总纲",
    summary: "补充主线转折",
    status: "pending",
    approvalMode: "request-approval",
    baseRevision: "v1:1:proposal-base",
    proposedRevision: "v1:1:proposal-next",
    proposedText: "## 新主线\n\n主角发现旧账本。",
    toolCallIds: ["tool_one"],
    additions: 2,
    deletions: 0,
    hunks: [],
    createdAt: "2026-12-25T00:00:00.000Z",
    updatedAt: "2026-12-25T00:00:00.000Z",
    ...patch
  };
}

function item(patch: Partial<WriteApprovalItem> = {}): WriteApprovalItem {
  const value = proposal();
  return {
    key: "proposal:proposal_one",
    state: "waiting",
    result: {
      title: value.title,
      summary: value.summary,
      toolCallIds: value.toolCallIds
    },
    proposal: value,
    target: {
      kind: "edit-proposal",
      runId: value.runId,
      proposalId: value.id
    },
    review: {
      runId: value.runId,
      proposalId: value.id,
      reviewable: true
    },
    ...patch
  };
}

async function render(items: WriteApprovalItem[]): Promise<string> {
  return renderToString(
    createSSRApp({
      render: () =>
        h(AgentWriteApprovalCard, {
          items,
          submitting: false,
          submitFailed: false
        })
    })
  );
}

describe("AgentWriteApprovalCard", () => {
  it("starts compact and does not make bulk acceptance the only visible choice", async () => {
    const html = await render([item()]);

    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("总纲");
    expect(html).not.toContain("主角发现旧账本");
    expect(html).not.toContain("全部接受");
    expect(html).not.toContain("全部拒绝");
  });

  it("keeps explicit bulk decisions for multiple reviewable items", async () => {
    const html = await render([
      item(),
      item({
        key: "proposal:proposal_two",
        proposal: proposal({ id: "proposal_two", title: "人物设定" }),
        result: { title: "人物设定", toolCallIds: ["tool_two"] },
        review: {
          runId: "run_one",
          proposalId: "proposal_two",
          reviewable: true
        }
      })
    ]);

    expect(html).toContain("全部接受");
    expect(html).toContain("全部拒绝");
    expect(html).toContain("批量：");
  });

  it("opens a readable item and forwards its edited acceptance and individual rejection", async () => {
    const reviewEdit = vi.fn();
    const secondProposal = proposal({
      id: "proposal_two",
      title: "人物设定",
      proposedText: "## 人物拟稿\n\n她把钥匙交给了同伴。"
    });
    const items = [
      item({
        proposal: proposal({
          proposedText: "## 可读拟稿\n\n主角在雨夜找到旧账本。",
          hunks: buildAgentTextDiff(
            "旧稿",
            "## 可读拟稿\n\n主角在雨夜找到旧账本。"
          ).hunks
        })
      }),
      item({
        key: "proposal:proposal_two",
        result: {
          title: secondProposal.title,
          summary: secondProposal.summary,
          toolCallIds: secondProposal.toolCallIds
        },
        proposal: secondProposal,
        target: {
          kind: "edit-proposal",
          runId: secondProposal.runId,
          proposalId: secondProposal.id
        },
        review: {
          runId: secondProposal.runId,
          proposalId: secondProposal.id,
          reviewable: true
        }
      })
    ];
    const view = renderBindings(
      AgentWriteApprovalCard,
      {
        items,
        submitting: false,
        submitFailed: false,
        onReviewEdit: reviewEdit
      },
      createPinia()
    );

    try {
      const toggles = () =>
        bindingDescendants(view.root).filter(
          (node) =>
            node.tag === "button" &&
            node.props.class === "write-approval-row-toggle"
        );
      expect(toggles()).toHaveLength(2);
      expect(bindingText(view.root)).not.toContain("主角在雨夜找到旧账本");
      activate(toggles()[0]!);
      await nextTick();
      await nextTick();
      expect(bindingText(view.root)).toContain("主角在雨夜找到旧账本");
      expect(bindingText(view.root)).not.toContain("旧稿");

      const editButton = bindingDescendants(view.root).find(
        (node) =>
          node.tag === "button" && node.props.class === "edit-review-button"
      );
      expect(editButton).toBeDefined();
      activate(editButton!);
      await nextTick();
      const editor = bindingDescendants(view.root).find(
        (node) => node.tag === "textarea"
      );
      expect(editor).toBeDefined();
      inputBinding(editor as BindingNode, "## 我的修订\n\n主角先核对账本。 ");
      await nextTick();
      const acceptEdited = bindingDescendants(view.root).find(
        (node) =>
          node.tag === "button" &&
          String(node.props.class).includes("is-accept")
      );
      expect(acceptEdited).toBeDefined();
      activate(acceptEdited!);
      expect(reviewEdit).toHaveBeenCalledWith({
        runId: "run_one",
        proposalId: "proposal_one",
        decision: "accept",
        editedText: "## 我的修订\n\n主角先核对账本。 "
      });

      activate(toggles()[1]!);
      await nextTick();
      expect(bindingText(view.root)).toContain("她把钥匙交给了同伴。");
      const rows = bindingDescendants(view.root).filter(
        (node) => node.tag === "li"
      );
      const rejectSecond = bindingDescendants(rows[1]!).find(
        (node) =>
          node.tag === "button" &&
          String(node.props.class).includes("is-reject")
      );
      expect(rejectSecond).toBeDefined();
      activate(rejectSecond!);
      expect(reviewEdit).toHaveBeenLastCalledWith({
        runId: "run_one",
        proposalId: "proposal_two",
        decision: "reject"
      });
    } finally {
      view.app.unmount();
    }
  });

  it("does not offer bulk decisions for settled items", async () => {
    const html = await render([
      item({
        state: "saved",
        review: {
          runId: "run_one",
          proposalId: "proposal_one",
          reviewable: false
        }
      })
    ]);

    expect(html).not.toContain("全部接受");
    expect(html).not.toContain("全部拒绝");
  });
});
