import type { AgentTool } from "@earendil-works/pi-agent-core";
import { Type } from "@earendil-works/pi-ai";
import {
  TEAM_RESULT_MAX_CHARACTERS,
  type TeamResultMetadata
} from "@maomaoxiezuo/contracts";
import { textResult } from "./subagent-helpers";

/** Append-only section receipts; retries cannot overwrite an already delivered unit. */
export function createTeamResultCapture(
  expected: readonly string[],
  pageCharacters: number,
  checkpoint: (
    sectionId: string,
    content: string,
    metadata: TeamResultMetadata
  ) => void,
  continuedFrom?: string,
  priorSections: readonly string[] = []
) {
  const sections = new Map<string, string>();
  const previousSections = new Set(priorSections);
  let fragments = "";
  let overflow = false;
  const sectionGroups = () => {
    const grouped = new Map<string, string[]>();
    for (const id of expected) grouped.set(id, []);
    // Submission enforces part1, part2, …, then the base id.
    for (const id of sections.keys()) {
      const base = id.replace(/\/part[1-9]\d*$/u, "");
      const group = grouped.get(base);
      if (group) group.push(id);
      else grouped.set(base, [id]);
    }
    return grouped;
  };
  const orderedIds = () => [...sectionGroups().values()].flat();
  const sectionTexts = (): Readonly<Record<string, string>> =>
    Object.fromEntries(
      [...sectionGroups()]
        .filter(([, ids]) => ids.length)
        .map(([id, ids]) => [
          id,
          ids.map((part) => sections.get(part)!).join("\n\n")
        ])
    );
  const text = () =>
    sections.size
      ? orderedIds()
          .map((id) => sections.get(id)!)
          .join("\n\n")
      : fragments;
  const missing = () =>
    [...sectionGroups().keys()].filter((id) => !sections.has(id));
  const metadata = (complete = false): TeamResultMetadata => {
    const missingSections = missing();
    const sectionLengths = [...sectionGroups().values()]
      .filter((ids) => ids.length)
      .map(
        (ids) =>
          ids.reduce((length, id) => length + sections.get(id)!.length, 0) +
          (ids.length - 1) * 2
      );
    return {
      ...(continuedFrom ? { continuedFrom } : {}),
      ...(expected.length ? { expectedSections: [...expected] } : {}),
      ...(sectionLengths.length ? { sectionLengths } : {}),
      characterCount: text().length,
      complete: complete && !overflow && missingSections.length === 0,
      completedSections: orderedIds(),
      missingSections
    };
  };
  return {
    text,
    metadata,
    missing,
    hasSections: () => sections.size > 0,
    isCompleteExpected: () =>
      expected.length > 0 && !overflow && missing().length === 0,
    isCompleteUnstructured: () =>
      expected.length === 0 &&
      sections.size > 0 &&
      !overflow &&
      missing().length === 0,
    sectionTexts,
    exceeded: () => overflow,
    appendFragment(content: string) {
      const remaining = TEAM_RESULT_MAX_CHARACTERS - fragments.length;
      if (content.length > remaining) overflow = true;
      let end = Math.min(content.length, remaining);
      if (
        end < content.length &&
        /[\uD800-\uDBFF]/u.test(content[end - 1] ?? "")
      )
        end--;
      fragments += content.slice(0, end);
    },
    tool: {
      name: "submit_team_result",
      label: "分段交付团队成果",
      executionMode: "sequential" as const,
      description: `分段提交本任务的完整成品并保存会话检查点，不修改作品。每次只交一个明确单元，content 最多 ${pageCharacters} 字符；过长的单元使用“单元ID/part1”等分段 ID，最后用单元原 ID 提交该单元的最后一段。已提交的内容不能重写或概括，后续仅补未交部分。${expected.length ? `必须逐项提交：${expected.join("、")}` : "section_id 使用唯一且有意义的集号/章节/段落标识。"}`,
      parameters: Type.Object({
        section_id: Type.String({ minLength: 1, maxLength: 120 }),
        content: Type.String({ minLength: 1, maxLength: pageCharacters })
      }),
      execute: async (_callId: string, raw: unknown) => {
        const params = raw as { section_id: string; content: string };
        if (
          !params ||
          typeof params.section_id !== "string" ||
          !params.section_id.trim() ||
          params.section_id.length > 120 ||
          typeof params.content !== "string" ||
          !params.content.trim() ||
          params.content.length > pageCharacters
        )
          throw new Error(
            `一次提交须有有效单元 ID，正文不超过 ${pageCharacters} 字符；请分段，已有内容保留。`
          );
        const id = params.section_id;
        const baseId = id.replace(/\/part[1-9]\d*$/, "");
        if (expected.length && !expected.includes(baseId))
          throw new Error("交付单元不在本批范围内。请只提交本批列出的单元。");
        const part = /\/part([1-9]\d*)$/.exec(id);
        if (
          part &&
          Number(part[1]) > 1 &&
          !sections.has(`${baseId}/part${Number(part[1]) - 1}`) &&
          !previousSections.has(`${baseId}/part${Number(part[1]) - 1}`)
        )
          throw new Error("请按 part1、part2 顺序提交，避免丢失中间段落。");
        if (part && sections.has(baseId) && !sections.has(id))
          throw new Error("该单元已完成，不能再追加。请交回总编审阅修改。");
        const previous = sections.get(id);
        if (previous !== undefined && previous !== params.content)
          throw new Error(
            "该单元已保存，不能覆盖；请继续未交部分。修改交回总编审阅。"
          );
        if (previous === undefined) {
          if (
            text().length + params.content.length + 2 >
            TEAM_RESULT_MAX_CHARACTERS
          )
            throw new Error("本次成果超过保存上限，请拆小任务，已交内容保留。");
          sections.set(id, params.content);
          checkpoint(id, params.content, metadata());
        }
        return textResult(
          `已保存单元 ${id}。${missing().length ? `待补：${missing().join("、")}` : "本批列出的单元均已提交。"} 不要重复成品，用简短交接结束。`,
          { sectionId: id }
        );
      }
    } satisfies AgentTool
  };
}
export type TeamResultCapture = ReturnType<typeof createTeamResultCapture>;
