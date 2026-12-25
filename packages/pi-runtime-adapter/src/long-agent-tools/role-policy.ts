import type { LongConversationRole } from "@maomaoxiezuo/contracts";
import type { LongResolvedTarget } from "./target";
import type { LongCreateKind } from "./entity-registry";

/** Explicit channels narrow the existing profile permissions; auto keeps legacy access. */
export function assertLongRoleWrite(
  role: LongConversationRole | undefined,
  target: "body" | "structure" | "continuity" | "commit"
): void {
  if (!role || role === "auto") return;
  if (role === "review")
    throw new Error(
      "「审稿 / 质检」通道只读。修改正文请切至「正文写作」，修改章卡或结构请切至「规划 / 大纲」通道。"
    );
  if (role === "planning" && (target === "body" || target === "commit"))
    throw new Error(
      "「规划 / 大纲」通道不能写入正文或提交连续性记录，若要执笔，使用「正文写作」交接工具 handoff_to_drafting。"
    );
  if (role === "drafting" && target === "structure")
    throw new Error(
      "「正文写作」通道不能修改章卡、卷纲、剧情或人物核心档案，若要梳理结构，使用「规划 / 大纲」交接工具 handoff_to_planning。"
    );
}

export function longEditRoleTarget(
  target: LongResolvedTarget,
  metadata: boolean
): "body" | "structure" | "continuity" {
  if (metadata) return "structure";
  if (target.stage === "draft") return "body";
  if (target.stage === "continuity") return "continuity";
  return "structure";
}

export function longCreateRoleTarget(kind: LongCreateKind) {
  return kind.startsWith("continuity_") ? "continuity" : "structure";
}
