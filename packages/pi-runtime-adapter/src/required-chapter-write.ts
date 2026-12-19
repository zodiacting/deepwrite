import {
  longChapterBodyFileId,
  longChapterCardFileId
} from "@maomaoxiezuo/contracts";
import type { AgentRunAssembly, AgentRunBuildContext } from "./kernel/run-plan";
import type { AgentRunInput } from "./runtime-types";
import { isDraftingPrompt } from "./workspace-skill-references";

// Only direct, single-document commands. Never infer permission from the
// assistant's answer, a quoted request, an attachment or an earlier turn.
export function requestedChapterWrite(input: AgentRunInput) {
  const workspace = input.workspaceContext?.longWorkspace;
  if (!workspace || input.conversationRole === "review") return;
  const prompt = input.prompt
    .replace(/\s+/gu, "")
    .replace(/吧?[。！!.]*$/u, "")
    .replace(/^(?:请|帮我|麻烦|直接|现在|先|继续|开始|把|将|给我)+/u, "");
  const action =
    "写出来|写出|写完整|写完|写好|写入|写|补全|补完|完善|完成|生成|起草|撰写|重写|续写|保存|修改|更新|填好|填完|补写|填充|制作|做完|做";
  const target = prompt.replace(
    new RegExp(`^(?:${action})|(?:${action})$`, "u"),
    ""
  );
  if (target === prompt) return;
  const match =
    /^(?:(第[\d零〇一二三四五六七八九十百千万两]+章)|(?:当前|本|这)(?:一?章)?)?的?(章卡|正文|草稿)?$/u.exec(
      target
    );
  if (!match || !target) return;
  const card = match[2] === "章卡";
  if (!card && !match[2] && !isDraftingPrompt(input.prompt)) return;
  if (
    (card && input.conversationRole === "drafting") ||
    (!card && input.conversationRole === "planning")
  )
    return;
  const chapters = workspace.navigation.chapterCards;
  const label = match[1];
  const active =
    workspace.activeRoot === "plot_design"
      ? (workspace.plotFocus?.chapterCardId ?? workspace.activeChapterCardId)
      : workspace.activeChapterCardId;
  const candidates = label
    ? chapters.filter(
        (chapter) =>
          chapter.title.replace(/\s+/gu, "").startsWith(label) ||
          `第${chapter.narrativeOrder}章` === label ||
          (chapter.narrativeOrder <= 10 &&
            label === `第${"零一二三四五六七八九十"[chapter.narrativeOrder]}章`)
      )
    : chapters.filter((chapter) => chapter.id === active);
  if (candidates.length !== 1) return;
  const id = candidates[0]!.id;
  return {
    bookId: workspace.bookId,
    id,
    fileId: card ? longChapterCardFileId(id) : longChapterBodyFileId(id),
    document: card ? "card" : "body",
    name: card ? "章卡" : "正文"
  };
}

export function requiredChapterWrite(
  input: AgentRunInput,
  context: AgentRunBuildContext
): AgentRunAssembly["requiredDelivery"] {
  const target = requestedChapterWrite(input);
  if (!target) return;
  const { name, id, document, fileId, bookId } = target;
  let pending: string | undefined;
  let saved = false;
  let failure: string | undefined;
  let superseded = false;
  context.onWriteApprovalSettled((ids, response) => {
    if (!pending || !ids.includes(pending)) return;
    const call = pending;
    pending = undefined;
    const receipt = response?.items.find((item) =>
      item.toolCallIds?.includes(call)
    );
    saved = receipt?.status === "saved";
    failure = saved
      ? undefined
      : receipt?.status === "rejected"
        ? `已拒绝本次${name}修改，未写入。`
        : receipt?.status === "conflict"
          ? `${name}版本冲突，未写入。请核对当前内容后重试。`
          : `未确认${name}保存成功。请先核对编辑器内容，再决定是否重试。`;
  });
  return {
    recovery: `本轮尚未提交目标${name}。聊天中的文字不会写入作品。请先用 read 核对 id=${id}、document=${document} 的最新内容，再用 edit 向同一文件提交。沿用已有草稿，遵守原有格式、审批和手改保护。若工具报错，按错误修正。不要声称已保存或让作者手动复制。`,
    missing: `${name}未写入。自动补交后仍未收到目标文件的有效修改。请换用支持工具调用的模型，或在本对话中重试。`,
    observe(event) {
      if (
        event.type === "agent.steering_delivered" ||
        (event.type === "agent.user_input_requested" &&
          event.payload.source !== "write_approval")
      )
        superseded = true;
      if (
        event.type !== "long.mutation_proposal" &&
        event.type !== "long.chapter_write_proposal"
      )
        return;
      if (
        event.payload.bookId !== bookId ||
        !event.payload.batch.documentWrites?.some(
          (write) => write.fileId === fileId && write.content.trim()
        )
      )
        return;
      pending = event.payload.toolCallId;
      saved = false;
    },
    status() {
      if (pending) return `未收到${name}的保存回执，请先核对编辑器内容。`;
      return failure ?? (saved || superseded);
    }
  };
}
