import type { UserMessage } from "@earendil-works/pi-ai";
import type { ConversationCheckpoint } from "@maomaoxiezuo/contracts";
import type { ContextRefs } from "./types";
const REFS_PER_KIND_IN_SUMMARY = 40;
const REF_LABELS: Record<keyof ContextRefs, string> = {
  read: "已完整读取",
  proposed: "已提交修改",
  skills: "已加载技能",
  materials: "已查阅素材"
};

export const CHECKPOINT_PREFIX =
  "【较早对话的压缩检查点】\n以下是本会话较早轮次的结构化摘要，由系统生成。作品正文、设定与结构以作品当前内容为准；压缩前读取过的正文已不在上下文中，修改已有内容前请重新读取。\n\n<summary>\n";
export const CHECKPOINT_SUFFIX = "\n</summary>";

function refsBlock(refs: ContextRefs): string {
  const lines = (Object.keys(REF_LABELS) as Array<keyof ContextRefs>).flatMap(
    (kind) => {
      const values = refs[kind].slice(-REFS_PER_KIND_IN_SUMMARY);
      return values.length ? [`${REF_LABELS[kind]}：${values.join("、")}`] : [];
    }
  );
  return lines.length
    ? `\n\n<系统追踪的引用>\n${lines.join("\n")}\n</系统追踪的引用>`
    : "";
}

/** Strips a previous refs block so iterative updates do not nest them. */
export function withoutRefsBlock(summary: string): string {
  return summary.replace(
    /\n*<系统追踪的引用>[\s\S]*?<\/系统追踪的引用>\s*$/,
    ""
  );
}

export function checkpointMessage(
  checkpoint: ConversationCheckpoint,
  rehydration: string | undefined,
  timestamp: number
): UserMessage {
  return {
    role: "user",
    content: [
      {
        type: "text",
        text: `${CHECKPOINT_PREFIX}${checkpoint.summary}${CHECKPOINT_SUFFIX}${checkpoint.refs ? refsBlock(checkpoint.refs) : ""}`
      },
      ...(rehydration
        ? [
            {
              type: "text" as const,
              text: `【压缩后恢复的参考内容（系统从技能库与作品中重新读取，不是对话记录）】\n${rehydration}`
            }
          ]
        : [])
    ],
    timestamp
  };
}
