import {
  CONSERVATIVE_TEXT_TOKEN_WEIGHTS,
  estimateTextTokens,
  type TransformationDecision,
  type TransformationJob,
  type TransformationUnit
} from "@maomaoxiezuo/contracts";
import { planningSlots } from "./planning";
import type { SourceSnapshot } from "./source";

export interface TransformationDraftEvidence {
  sectionId: string;
  endState: string;
  body: string;
  relation?: "previous" | "current" | "next";
}

interface EvidenceChapter {
  order: number;
  title: string;
  card: string;
  text: string;
}

export function buildTransformationEvidence(input: {
  job: TransformationJob;
  unit: TransformationUnit;
  snapshot: SourceSnapshot;
  budget: number;
  decisions: TransformationDecision[];
  chapters: EvidenceChapter[];
  drafts: TransformationDraftEvidence[];
}) {
  const { job, unit, snapshot, budget, decisions, chapters } = input;
  const compactStructure = unit.phase === "structure";
  const compactPlanning = unit.phase === "plan";
  const drafts = input.drafts.map((draft) => ({
    ...draft,
    endState: draft.endState.slice(0, 1_000)
  }));
  const strategy = scopeStrategy(job, unit, chapters, drafts);
  const contextLimit = compactStructure || compactPlanning ? 2_000 : 12_000;
  const contextTruncated = snapshot.context.length > contextLimit;
  const base = {
    source: job.sourceTitle,
    sourceChapterCount: job.sourceChapterCount,
    kind: job.kind,
    options: job.options,
    brief: job.options.brief,
    context: `${snapshot.context.slice(0, contextLimit)}${contextTruncated ? "\n〔上下文节选已截断〕" : ""}`,
    contextTruncated,
    phase: unit.phase,
    section: unit.sectionId
      ? job.plan?.sections.find(({ id }) => id === unit.sectionId)
      : undefined,
    strategy,
    decisions: decisions.map((decision) => ({
      chapterOrder: decision.chapterOrder,
      action: decision.action,
      functions: decision.functions,
      reason: decision.reason.slice(
        0,
        compactStructure ? 240 : compactPlanning ? 120 : 600
      ),
      preservedInformation: decision.preservedInformation.slice(
        0,
        compactStructure ? 320 : compactPlanning ? 160 : 800
      ),
      ...(decision.mergeIntoOrder === undefined
        ? {}
        : { mergeIntoOrder: decision.mergeIntoOrder }),
      risk: decision.risk.slice(
        0,
        compactStructure ? 160 : compactPlanning ? 80 : 400
      )
    })),
    chapters,
    ...(compactPlanning ? { planningSlots: planningSlots(job, unit) } : {}),
    drafts
  };
  const originalTexts = [
    ...chapters.flatMap(({ text, card }) =>
      compactStructure ? [card] : [text, card]
    ),
    ...drafts.map(({ body }) => body)
  ];
  for (const chapter of chapters)
    if (chapter.card.length > 6_000)
      chapter.card = `${chapter.card.slice(0, 3_000)}\n〔中间省略〕\n${chapter.card.slice(-3_000)}`;
  const blank = structuredClone(base);
  for (const chapter of blank.chapters) {
    chapter.text = "";
    chapter.card = "";
  }
  for (const draft of blank.drafts) draft.body = "";
  const fixedTokens = estimateTextTokens(
    JSON.stringify(blank),
    CONSERVATIVE_TEXT_TOKEN_WEIGHTS
  );
  const textCount = originalTexts.length;
  const availableCharacters = Math.floor(
    Math.max(0, budget - fixedTokens - 128) /
      CONSERVATIVE_TEXT_TOKEN_WEIGHTS.nonAscii
  );
  if (textCount && availableCharacters < textCount * 80)
    throw new Error(
      "当前模型上下文不足以覆盖本单元全部章节与审校正文，请更换上下文容量更大的模型。"
    );
  const remaining = Math.max(0, availableCharacters - textCount * 80);
  const totalLength = Math.max(
    1,
    originalTexts.reduce((sum, text) => sum + text.length, 0)
  );
  const fit = (text: string) => {
    const limit = 80 + Math.floor((remaining * text.length) / totalLength);
    return text.length <= limit
      ? text
      : `${text.slice(0, Math.ceil(limit * 0.7))}\n〔中间节选，未省略章节〕\n${text.slice(-Math.floor(limit * 0.3))}`;
  };
  for (const chapter of chapters) {
    chapter.text = fit(chapter.text);
    chapter.card = fit(chapter.card);
  }
  const fitTail = (text: string) => {
    const limit = 80 + Math.floor((remaining * text.length) / totalLength);
    return text.length <= limit
      ? text
      : `〔前文省略，保留接续末段〕\n${text.slice(-limit)}`;
  };
  const fitHead = (text: string) => {
    const limit = 80 + Math.floor((remaining * text.length) / totalLength);
    return text.length <= limit
      ? text
      : `${text.slice(0, limit)}\n〔后文节选〕`;
  };
  for (const draft of base.drafts)
    draft.body =
      draft.relation === "previous"
        ? fitTail(draft.body)
        : draft.relation === "next"
          ? fitHead(draft.body)
          : fit(draft.body);
  const evidence = JSON.stringify(base);
  if (estimateTextTokens(evidence, CONSERVATIVE_TEXT_TOKEN_WEIGHTS) > budget)
    throw new Error(
      "当前模型证据预算不足以保留全部授权内容，请更换上下文容量更大的模型。"
    );
  return evidence;
}

function scopeStrategy(
  job: TransformationJob,
  unit: TransformationUnit,
  chapters: readonly EvidenceChapter[],
  drafts: readonly TransformationDraftEvidence[]
) {
  const strategy = job.plan?.strategy ?? job.structureStrategy;
  if (!strategy) return undefined;
  const orders = new Set(unit.sourceOrders);
  const evidenceText = [
    ...chapters.flatMap(({ title, card, text }) => [title, card, text]),
    ...drafts.map(({ body }) => body)
  ].join("\n");
  const mentionedMerges = strategy.characterMerges.filter(
    ({ sourceNames, targetName }) =>
      [...sourceNames, targetName].some(
        (name) => name.length > 1 && evidenceText.includes(name)
      )
  );
  const characterMerges = (
    mentionedMerges.length ? mentionedMerges : strategy.characterMerges
  )
    .slice(0, 12)
    .map(({ sourceNames, targetName, reason }) => ({
      sourceNames: sourceNames.slice(0, 8).map((name) => name.slice(0, 80)),
      targetName: targetName.slice(0, 80),
      reason: reason.slice(0, 240)
    }));
  const arcs = strategy.arcs
    .filter((arc) => arc.sourceOrders.some((order) => orders.has(order)))
    .slice(0, 24)
    .map((arc) => ({
      title: arc.title.slice(0, 120),
      summary: arc.summary.slice(0, 600),
      sourceOrders: arc.sourceOrders.filter((order) => orders.has(order))
    }));
  return {
    premise: strategy.premise.slice(0, 500),
    theme: strategy.theme.slice(0, 240),
    protagonistArc: strategy.protagonistArc.slice(0, 500),
    ending: strategy.ending.slice(0, 600),
    rules: strategy.rules.slice(0, 1_200),
    characterMerges,
    arcs
  };
}
