import type { AgentTool } from "@earendil-works/pi-agent-core";
import { Type } from "@earendil-works/pi-ai";
import {
  TEAM_RESULT_MAX_CHARACTERS,
  TEAM_RESULT_PAGE_CHARACTERS,
  type TeamResultMetadata,
  type TeamResultReadQuery,
  type TeamResultReadResult
} from "@maomaoxiezuo/contracts";
import { formatProseGeometryReceipt } from "./prose-geometry";
import { textResult } from "./subagent-helpers";

export interface StoredTeamResult {
  id: string;
  name: string;
  text: string;
  metadata: TeamResultMetadata;
  includeProseGeometry?: boolean;
}
export function createTeamResultStore(
  sessionId: string,
  readPersisted?: (
    query: TeamResultReadQuery,
    signal?: AbortSignal
  ) => Promise<TeamResultReadResult>
) {
  const results = new Map<string, StoredTeamResult>();
  const store = {
    put(result: StoredTeamResult) {
      if (result.text.length > TEAM_RESULT_MAX_CHARACTERS)
        throw new Error("团队成果超过本地保存上限，请拆小任务；已有成果保留。");
      results.set(result.id, result);
    },
    get(id: string) {
      return results.get(id);
    },
    async read(
      id: string,
      offset: number,
      limit: number,
      signal?: AbortSignal
    ): Promise<TeamResultReadResult> {
      signal?.throwIfAborted();
      const result = results.get(id);
      if (!result)
        return (
          readPersisted?.({ sessionId, resultId: id, offset, limit }, signal) ??
          null
        );
      let end = Math.min(result.text.length, offset + limit);
      if (
        end < result.text.length &&
        /[\uD800-\uDBFF]/u.test(result.text[end - 1] ?? "")
      )
        end = end - 1 > offset ? end - 1 : end + 1;
      const content = result.text.slice(offset, end);
      const next = offset + content.length;
      return {
        ...(result.metadata.continuedFrom
          ? { continuedFrom: result.metadata.continuedFrom }
          : {}),
        resultId: id,
        content,
        totalCharacters: result.text.length,
        nextOffset: next < result.text.length ? next : null,
        complete: result.metadata.complete,
        completedSections: result.metadata.completedSections,
        missingSections: result.metadata.missingSections
      };
    },
    tool(): AgentTool {
      return {
        name: "read_team_result",
        label: "读取团队完整成果",
        description:
          "按 result_id 分段读取当前会话已保存的团队成果，不重派生成。先读摘要中的成果 ID，再按 nextOffset 续读到 null 后才能声称全文已读。result_id 不填时列出成果 ID。完整性字段只表示提交是否齐全，不代表审稿通过。",
        parameters: Type.Object({
          result_id: Type.Optional(
            Type.String({ minLength: 1, maxLength: 200 })
          ),
          offset: Type.Optional(
            Type.Integer({ minimum: 0, maximum: TEAM_RESULT_MAX_CHARACTERS })
          ),
          limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 12_000 }))
        }),
        execute: async (_id, params, signal) => {
          const args = params as {
            result_id?: string;
            offset?: number;
            limit?: number;
          };
          if (!args.result_id) {
            const current = [...results.values()]
              .map(
                (result) =>
                  `${result.id}｜${result.name}｜${result.text.length} 字符｜${result.metadata.complete ? "提交齐全" : "部分成果"}`
              )
              .join("\n");
            const historical = await readPersisted?.(
              {
                sessionId,
                resultId: "list",
                offset: args.offset ?? 0,
                limit: args.limit ?? TEAM_RESULT_PAGE_CHARACTERS
              },
              signal
            );
            return textResult(
              [current, historical?.content].filter(Boolean).join("\n") ||
                "本会话尚无可读取的成果。",
              { nextOffset: historical?.nextOffset ?? null }
            );
          }
          const page = await store.read(
            args.result_id,
            args.offset ?? 0,
            args.limit ?? TEAM_RESULT_PAGE_CHARACTERS,
            signal
          );
          return textResult(
            page
              ? JSON.stringify(page)
              : "未找到成果。请核对当前会话与成果 ID；不要将缺失原文当作已阅读。",
            page
          );
        }
      };
    }
  };
  return store;
}
export type TeamResultStore = ReturnType<typeof createTeamResultStore>;

export function teamResultHandoff(
  result: StoredTeamResult,
  previewCharacters = 2_000,
  english = false
): string {
  const preview = result.text.slice(0, previewCharacters);
  const geometryReceipt = result.includeProseGeometry
    ? formatProseGeometryReceipt(result.text, english)
    : null;
  return [
    `【${result.metadata.complete ? "提交齐全" : "部分成果，尚未完成"}】成果 ID：${result.id}；全文 ${result.text.length} 字符。`,
    ...(geometryReceipt ? [geometryReceipt] : []),
    ...(result.metadata.missingSections.length
      ? [`待补单元：${result.metadata.missingSections.join("、")}`]
      : []),
    ...(result.metadata.continuedFrom
      ? [
          `这是续补内容，前文成果 ID：${result.metadata.continuedFrom}。必须沿 continuedFrom 读取原成果，按单元合并，不能把续补单独当作全部正文。`
        ]
      : []),
    preview,
    ...(preview.length < result.text.length
      ? [
          "【以上仅为预览，全文已保留】必须调用 read_team_result 按 nextOffset 分段读取全文后再合并、改写或审稿；不要因预览不全而重派或压缩成极简版。"
        ]
      : [])
  ].join("\n");
}
