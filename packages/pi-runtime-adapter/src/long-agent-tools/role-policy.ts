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
      "「规划 / 大纲」通道不能写入正文或提交连续性记录，请切至「正文写作」通道。"
    );
  if (role === "drafting" && target === "structure")
    throw new Error(
      "「正文写作」通道不能修改章卡、卷纲、剧情或人物核心档案，请切至「规划 / 大纲」通道。"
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
