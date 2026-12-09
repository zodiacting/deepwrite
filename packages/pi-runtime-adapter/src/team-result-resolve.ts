import {
  localizedText,
  TEAM_RESULT_MAX_CHARACTERS,
  TEAM_RESULT_PAGE_CHARACTERS,
  type LocalizedText,
  type PromptLocale,
  type TeamResultMetadata,
  type TeamResultReadResult
} from "@maomaoxiezuo/contracts";
import type { StoredTeamResult } from "./team-result-store";

type ReadResult = (
  id: string,
  offset: number,
  limit: number,
  signal?: AbortSignal
) => Promise<TeamResultReadResult>;

interface ResultEntry {
  text: string;
  name?: string;
  sections?: Readonly<Record<string, string>>;
  metadata: Pick<
    TeamResultMetadata,
    | "continuedFrom"
    | "complete"
    | "completedSections"
    | "missingSections"
    | "expectedSections"
    | "sectionLengths"
  >;
}

export interface ResolveFullTeamResultOptions {
  sectionId?: string;
  includeSections?: boolean;
  signal?: AbortSignal;
  locale?: PromptLocale;
}

export const MAX_TEAM_RESULT_CHAIN_DEPTH = 20;

function resolverError(
  locale: PromptLocale | undefined,
  message: LocalizedText
): never {
  throw new Error(localizedText(message, locale));
}

function sizeError(id: string, locale?: PromptLocale): never {
  return resolverError(locale, {
    "zh-CN": `团队成果 ${id} 超过保存上限，请按单元写入或拆小任务。`,
    "en-US": `Team result ${id} exceeds the size limit. Save by section or delegate smaller tasks.`
  });
}

function incompleteResultError(id: string, locale?: PromptLocale): never {
  return resolverError(locale, {
    "zh-CN": `团队成果 ${id} 尚未完整或执行失败，不能写入。请使用 resume_result_id 续交，或重新委派。`,
    "en-US": `Team result ${id} is incomplete or failed and cannot be persisted. Resume it with resume_result_id or delegate it again.`
  });
}

async function readEntry(
  id: string,
  read: ReadResult,
  { signal, locale }: ResolveFullTeamResultOptions
): Promise<ResultEntry | undefined> {
  let offset = 0;
  const chunks: string[] = [];
  let first: NonNullable<TeamResultReadResult> | undefined;
  for (;;) {
    signal?.throwIfAborted();
    const page = await read(id, offset, TEAM_RESULT_PAGE_CHARACTERS, signal);
    signal?.throwIfAborted();
    if (!page && !first) return undefined;
    const end = offset + (page?.content.length ?? 0);
    if (
      (page && page.totalCharacters > TEAM_RESULT_MAX_CHARACTERS) ||
      end > TEAM_RESULT_MAX_CHARACTERS
    )
      sizeError(id, locale);
    if (
      !page ||
      page.resultId !== id ||
      (first &&
        (page.totalCharacters !== first.totalCharacters ||
          page.continuedFrom !== first.continuedFrom ||
          page.complete !== first.complete)) ||
      (page.nextOffset === null
        ? end !== page.totalCharacters
        : page.nextOffset !== end ||
          end <= offset ||
          end >= page.totalCharacters)
    )
      resolverError(locale, {
        "zh-CN": `无法完整读取团队成果 ${id}，分页没有推进或原文已更改。`,
        "en-US": `Could not read all of team result ${id}. Pagination stalled or the source changed.`
      });
    first ??= page;
    chunks.push(page.content);
    if (page.nextOffset === null)
      return restoreSectionLayout(chunks.join(""), first);
    offset = page.nextOffset;
  }
}

function baseSectionId(id: string): string {
  return id.replace(/\/part[1-9]\d*$/u, "");
}

function restoreSectionLayout(
  text: string,
  metadata: ResultEntry["metadata"]
): ResultEntry {
  const { sectionLengths } = metadata;
  const ids = [...new Set(metadata.completedSections.map(baseSectionId))];
  if (!sectionLengths?.length || sectionLengths.length !== ids.length)
    return { text, metadata };
  const sections: [string, string][] = [];
  let offset = 0;
  for (const [index, id] of ids.entries()) {
    const end = offset + sectionLengths[index]!;
    sections.push([id, text.slice(offset, end)]);
    if (index < ids.length - 1 && text.slice(end, end + 2) !== "\n\n")
      return { text, metadata };
    offset = end + 2;
  }
  return {
    text,
    metadata,
    ...(offset === text.length + 2
      ? { sections: Object.fromEntries(sections) }
      : {})
  };
}

function sectionEntries(entry: ResultEntry): [string, string][] {
  // Metadata retains submission order even for numeric section IDs.
  const sections = entry.sections ?? {};
  const ids = new Set([
    ...entry.metadata.completedSections.map(baseSectionId),
    ...Object.keys(sections)
  ]);
  return [...ids].flatMap((id) =>
    Object.hasOwn(sections, id) ? [[id, sections[id]!]] : []
  );
}

function mergeSections(entries: readonly ResultEntry[]): Map<string, string[]> {
  const merged = new Map<string, string[]>();
  for (const entry of entries) {
    for (const [id, text] of sectionEntries(entry)) {
      const parts = merged.get(id);
      if (parts) parts.push(text);
      else merged.set(id, [text]);
    }
  }
  return merged;
}

/** The selected result must be complete and cover requirements across the chain. */
export async function resolveFullTeamResult(
  get: (id: string) => StoredTeamResult | undefined,
  read: ReadResult,
  resultId: string,
  options: ResolveFullTeamResultOptions = {}
): Promise<{
  resultId: string;
  text: string;
  name?: string;
  sections?: Record<string, string>;
  sectionOrder?: string[];
  sectionId?: string;
}> {
  const { locale, signal, sectionId } = options;
  const chain: ResultEntry[] = [];
  const visited = new Set<string>();
  let id: string | undefined = resultId;
  while (id !== undefined) {
    signal?.throwIfAborted();
    if (visited.has(id) || chain.length >= MAX_TEAM_RESULT_CHAIN_DEPTH)
      resolverError(locale, {
        "zh-CN": `团队成果 ${resultId} 的续补链存在循环引用或超过 ${MAX_TEAM_RESULT_CHAIN_DEPTH} 层。`,
        "en-US": `The continuation chain for team result ${resultId} contains a cycle or exceeds ${MAX_TEAM_RESULT_CHAIN_DEPTH} entries.`
      });
    visited.add(id);
    const entry: ResultEntry | undefined =
      get(id) ?? (await readEntry(id, read, options));
    if (!entry)
      resolverError(locale, {
        "zh-CN": `未找到团队成果 ${id}（请求成果 ${resultId}）。请核对当前会话与成果 ID。`,
        "en-US": `Team result ${id} was not found while resolving ${resultId}. Check the session and result ID.`
      });
    if (!chain.length && !entry.metadata.complete)
      incompleteResultError(resultId, locale);
    chain.push(entry);
    id = entry.metadata.continuedFrom;
  }
  const completedSections = new Set<string>();
  const expectedSections = new Set<string>();
  const missingSections = new Set<string>();
  // The chain is newest first, so only later submissions can clear a checkpoint's missing sections.
  for (const { metadata } of chain) {
    for (const id of metadata.missingSections)
      if (!completedSections.has(id)) missingSections.add(id);
    for (const id of metadata.completedSections) completedSections.add(id);
    for (const id of metadata.expectedSections ?? []) expectedSections.add(id);
  }
  for (const id of expectedSections)
    if (!completedSections.has(id)) missingSections.add(id);
  if (missingSections.size)
    resolverError(locale, {
      "zh-CN": `续补链尚缺交付单元：${[...missingSections].join("、")}。`,
      "en-US": `The continuation chain is missing required sections: ${[...missingSections].join(", ")}.`
    });
  if (
    [...completedSections].some((sectionId) => {
      const match = /^(.*)\/part[1-9]\d*$/u.exec(sectionId);
      return match !== null && !completedSections.has(match[1]!);
    })
  )
    incompleteResultError(resultId, locale);
  const name = chain[0]?.name;
  chain.reverse();
  const sections = mergeSections(chain);
  let segments: readonly string[];
  let sectionOrder: string[] | undefined;
  if (sectionId !== undefined) {
    const parts = sections.get(sectionId);
    const available = [
      ...new Set(chain.flatMap(({ metadata }) => metadata.completedSections))
    ];
    const lacksBreakdown = chain.some(
      (entry) =>
        !entry.sections &&
        (entry.metadata.completedSections
          .map(baseSectionId)
          .includes(sectionId) ||
          (entry.metadata.completedSections.length === 0 && entry.text))
    );
    if (!parts || lacksBreakdown)
      resolverError(locale, {
        "zh-CN": `无法逐字读取团队成果 ${resultId} 的单元 ${sectionId}。可用已完成单元：${available.join("、") || "无"}。平铺原文无法按单元定位。`,
        "en-US": `No complete verbatim section ${sectionId} for team result ${resultId}. Available completed sections: ${available.join(", ") || "none"}. Flat persisted text has no section breakdown.`
      });
    segments = parts;
  } else if (chain.every((entry) => entry.sections || !entry.text)) {
    const root = chain[0]!.metadata;
    const declaredOrder = root.expectedSections ?? [
      ...root.completedSections.map(baseSectionId),
      ...root.missingSections
    ];
    const order = new Set([...declaredOrder, ...sections.keys()]);
    sectionOrder = [...order].filter((id) => sections.has(id));
    segments = [...order].flatMap((id) => sections.get(id) ?? []);
  } else {
    // Legacy flat results have no reliable section boundaries.
    const ordered = new Set<string | ResultEntry>();
    for (const entry of chain) {
      if (entry.sections)
        for (const [id] of sectionEntries(entry)) ordered.add(id);
      else if (entry.text) ordered.add(entry);
    }
    segments = [...ordered].flatMap((entry) =>
      typeof entry === "string" ? (sections.get(entry) ?? []) : [entry.text]
    );
  }
  const size =
    segments.reduce((total, segment) => total + segment.length, 0) +
    Math.max(0, segments.length - 1) * 2;
  if (size > TEAM_RESULT_MAX_CHARACTERS) sizeError(resultId, locale);
  const text = segments.join("\n\n");
  if (!text.trim())
    resolverError(locale, {
      "zh-CN": `团队成果 ${resultId} 的原文为空，不能写入。`,
      "en-US": `Team result ${resultId} is empty and cannot be persisted.`
    });
  return {
    resultId,
    text,
    ...(options.includeSections &&
    sectionOrder &&
    sections.size &&
    !chain.some((entry) => !entry.sections && entry.text)
      ? {
          sectionOrder,
          sections: Object.fromEntries(
            [...sections].map(([id, parts]) => [id, parts.join("\n\n")])
          )
        }
      : {}),
    ...(name ? { name } : {}),
    ...(sectionId !== undefined ? { sectionId } : {})
  };
}
