import {
  TeamResultMetadataSchema,
  type TeamResultReadQuery,
  type TeamResultReadResult
} from "@maomaoxiezuo/contracts";
import type { Statements } from "./schema";
import type { JsonNodes, ValueRef } from "./json-nodes";
import type { MessageRecords, MessageRow } from "./message-records";
import { readDetail } from "./read-detail";

/** Read only the requested child's text chunks, without hydrating the whole conversation. */
export function readTeamResult(
  sql: Statements,
  nodes: JsonNodes,
  records: MessageRecords,
  query: TeamResultReadQuery
): TeamResultReadResult {
  const rows = sql
    .get(
      "SELECT m.message_id, m.position, m.value_ref, m.byte_length FROM messages m JOIN sessions s ON s.scope_key = m.scope_key AND s.session_id = m.session_id JOIN scopes sc ON sc.key = m.scope_key WHERE m.session_id = ? AND s.deleted = 0 AND sc.removed = 0 ORDER BY m.position DESC"
    )
    .all(query.sessionId) as MessageRow[];
  const scalar = (ref: ValueRef, path: string[]) => {
    const child = nodes.get(ref, path);
    return child ? nodes.read(child) : undefined;
  };
  const catalogue: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const runs = nodes.get(records.ref(row), ["subagentRuns"]);
    if (!runs || !("node" in runs)) continue;
    const array = nodes.node(runs.node);
    if (array.kind !== "array") continue;
    for (const run of array.entries) {
      const id = scalar(run, ["subagentRunId"]);
      if (query.resultId === "list") {
        const result = TeamResultMetadataSchema.safeParse(
          scalar(run, ["result"])
        );
        if (typeof id === "string" && !seen.has(id))
          catalogue.push(
            `${id}｜${scalar(run, ["name"]) ?? "成员"}｜${result.success ? result.data.characterCount : "未知"} 字符｜${result.success && result.data.complete ? "提交齐全" : "部分成果或旧记录"}`
          );
        if (typeof id === "string") seen.add(id);
        continue;
      }
      if (id !== query.resultId) continue;
      const parsed = TeamResultMetadataSchema.safeParse(
        scalar(run, ["result"])
      );
      const metadata = parsed.success ? parsed.data : undefined;
      let output = nodes.get(run, ["output"]);
      const sections = scalar(run, ["resultSections"]);
      let historicalSectionLengths: number[] | undefined;
      if (
        sections &&
        typeof sections === "object" &&
        !Array.isArray(sections)
      ) {
        const sectionValues = sections as Record<string, unknown>;
        if (
          metadata?.completedSections.length &&
          metadata.completedSections.every(
            (sectionId) => typeof sectionValues[sectionId] === "string"
          )
        ) {
          const lengths = new Map<string, number>();
          let groupCount = 0;
          let lastBaseId: string | undefined;
          for (const sectionId of metadata.completedSections) {
            const baseId = sectionId.replace(/\/part[1-9]\d*$/u, "");
            if (baseId !== lastBaseId) groupCount++;
            lastBaseId = baseId;
            const valueLength = (sectionValues[sectionId] as string).length;
            lengths.set(
              baseId,
              (lengths.get(baseId) ?? 0) +
                (lengths.has(baseId) ? 2 : 0) +
                valueLength
            );
          }
          if (groupCount === lengths.size)
            historicalSectionLengths = [...lengths.values()];
        }
        const text = (
          metadata?.completedSections.length
            ? metadata.completedSections.map((id) => sectionValues[id])
            : Object.values(sectionValues)
        )
          .filter((value) => typeof value === "string")
          .join("\n\n");
        output = {
          value: text,
          bytes: Buffer.byteLength(JSON.stringify(text)),
          chars: text.length
        };
      }
      if (!output) return null;
      const part = readDetail(nodes, output, 0, query.offset, query.limit * 6);
      if (part.encoding !== "text") return null;
      const totalCharacters =
        "value" in output && typeof output.value === "string"
          ? output.value.length
          : "node" in output
            ? (() => {
                const node = nodes.node(output.node);
                return node.kind === "text" ? node.size.textChars : 0;
              })()
            : 0;
      let end = Math.min(query.limit, part.chunk.length);
      if (
        end < part.chunk.length &&
        /[\uD800-\uDBFF]/u.test(part.chunk[end - 1] ?? "")
      )
        end = end - 1 > 0 ? end - 1 : end + 1;
      const content = part.chunk.slice(0, end);
      const next = query.offset + content.length;
      return {
        ...(metadata?.continuedFrom
          ? { continuedFrom: metadata.continuedFrom }
          : {}),
        resultId: query.resultId,
        expectedSections: metadata?.expectedSections,
        sectionLengths: metadata?.sectionLengths ?? historicalSectionLengths,
        content,
        totalCharacters,
        nextOffset: next < totalCharacters ? next : null,
        complete: metadata?.complete ?? false,
        completedSections: metadata?.completedSections ?? [],
        missingSections: metadata?.missingSections ?? []
      };
    }
  }
  if (query.resultId === "list") {
    const text = catalogue.join("\n");
    const content = text.slice(query.offset, query.offset + query.limit);
    const next = query.offset + content.length;
    return {
      resultId: "list",
      content,
      totalCharacters: text.length,
      nextOffset: next < text.length ? next : null,
      complete: true,
      completedSections: [],
      missingSections: []
    };
  }
  return null;
}
