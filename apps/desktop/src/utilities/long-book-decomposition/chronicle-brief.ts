import { eventSpans } from "@maomaoxiezuo/shared";
import type {
  DecompositionReadingCard,
  LongBookAnalysisChapter
} from "@maomaoxiezuo/contracts";
import {
  briefTokens,
  chapterDigestSections,
  type BriefSection
} from "./brief-text";
import type { BriefContext } from "./briefs";
import { readChronicleCards } from "./chronicle-event-refs";

type Chapter = DecompositionReadingCard["chapters"][number];

// Publisher positions are relative to a continuous run, not source chapter
// numbers. Skip fragments and never bridge skipped or non-narrative chapters.
function timelineHint(source: LongBookAnalysisChapter[], chapters: Chapter[]) {
  // A protagonist may appear in every unrelated story. Suppress their name
  // only in lexical scoring, never in the event ledger or the source text.
  const characterNames = new Set<string>();
  for (const chapter of chapters) {
    for (const name of chapter.characters) characterNames.add(name);
    for (const event of chapter.chapterEvents ?? [])
      for (const name of event.characters ?? []) characterNames.add(name);
  }
  const orders = new Set(
    chapters
      .filter(
        (c) => c.segmentIndex === undefined && c.chapterEvents?.length !== 0
      )
      .map((c) => c.order)
  );
  const runs: LongBookAnalysisChapter[][] = [];
  for (const c of source) {
    if (!orders.has(c.order)) continue;
    const last = runs.at(-1);
    if (last && last.at(-1)!.order + 1 === c.order) last.push(c);
    else runs.push([c]);
  }
  const spans = runs.flatMap((run) => {
    if (run.length < 2) return [];
    // Bound bigram work on unusually large chapters. The reader still sees the full text.
    const rows = run.map(({ title, volume, text }) => ({
      title,
      volume,
      text:
        text.length > 6000
          ? `${text.slice(0, 3000)}\n${text.slice(-3000)}`
          : text
    }));
    return eventSpans(
      rows,
      { runs: [] },
      { requireContinuity: true, characterNames }
    ).map(([a, b]) => `${run[a - 1]!.order}–${run[b - 1]!.order}`);
  });
  return spans.length
    ? `原文衔接参考（章号）：${spans.join("、")}。词汇相似不代表同一事件，区间可拆可并。`
    : "";
}

// Only adjacent beats can share a draft group. A repeated thread later in the
// book (or after a gap) does not grant a license to swallow intervening scenes.
function eventLines(chapters: Chapter[]) {
  let lastThread: string | undefined;
  let lastOrder = -1;
  return chapters.flatMap((c) => {
    const label = `第${c.order}章${c.segmentIndex === undefined ? "" : `片段${c.segmentIndex}`}`;
    if (!c.chapterEvents?.length) {
      lastThread = undefined;
      return [
        {
          key: label,
          fact: c.chapterEvents
            ? "无情节"
            : `旧章概：${[c.summary, ...c.events].join("；")}`
        }
      ];
    }
    return c.chapterEvents.map((e) => {
      const thread = e.eventThread;
      const same =
        thread &&
        lastThread === thread &&
        (lastOrder === c.order || lastOrder + 1 === c.order);
      lastOrder = c.order;
      lastThread = thread;
      const key = `${same ? "↳ " : ""}${label} [${c.chapterId}:${e.localId}]`;
      const fallback = e.localId === "chapter" && e.summary === c.summary;
      const fact = fallback
        ? `旧章概（非事件边界）：${[...c.events, c.summary].join("；")}`
        : [
            thread && !same ? `候选：${thread}` : "",
            `${e.title}：${e.summary}`,
            e.characters?.length ? `人物：${e.characters.join("、")}` : "",
            e.conflict && `冲突：${e.conflict}`,
            e.tags?.length ? `标签：${e.tags.join("、")}` : "",
            e.hookOrPayoff && `结果或悬念：${e.hookOrPayoff}`
          ]
            .filter(Boolean)
            .join("｜");
      return { key, fact };
    });
  });
}

function clip(text: string, tokens: number) {
  if (briefTokens(text) <= tokens) return text;
  const chars = Array.from(text);
  const size = Math.floor(tokens / 1.5);
  if (size < 3) return "";
  const left = Math.floor(size / 2);
  return (
    chars.slice(0, left).join("") +
    "…" +
    chars.slice(-(size - left - 1)).join("")
  );
}

// Keep both ends of oversized facts (setup and outcome). Never sample away
// an entire row from the event ledger as a topical dossier might do.
function renderTimeline(chapters: Chapter[], budget: number) {
  const rows = eventLines(chapters);
  const full = rows.map(({ key, fact }) => `${key} ${fact}`).join("\n");
  if (briefTokens(full) <= budget) return full;
  const note = "部分细节已压缩，可用 read_cards 按章核对。";
  const remaining = budget - briefTokens(note) - 1;
  const keys = rows.reduce((sum, { key }) => sum + briefTokens(key) + 1, 0);
  const share = Math.floor((remaining - keys) / Math.max(1, rows.length));
  if (share >= 12)
    return [
      note,
      ...rows.map(({ key, fact }) => `${key} ${clip(fact, share)}`)
    ].join("\n");
  // Even all identifiers might not fit with a tiny model and long IDs.
  const perChapter = Math.floor(remaining / Math.max(1, chapters.length)) - 1;
  return [
    note,
    ...chapters.map((c) => {
      const key = `第${c.order}章${c.segmentIndex === undefined ? "" : `片段${c.segmentIndex}`}：`;
      const events = c.chapterEvents?.map((e) => e.title).join("、");
      return (
        key +
        clip(
          [events, c.summary].filter(Boolean).join("；"),
          perChapter - briefTokens(key)
        )
      );
    })
  ].join("\n");
}

// Reserve space for repair instructions, staged progress and (in full modes)
// plot/foreshadowing evidence. A large chapter summary cannot evict all three.
function supplements(sections: BriefSection[], budget: number) {
  const populated = sections.filter((s) => s.lines.length);
  const share = Math.floor(budget / Math.max(1, populated.length)) - 2;
  return populated
    .map(({ title, lines }) => {
      const room = share - briefTokens(title) - 1;
      const body = lines.join("\n");
      if (briefTokens(body) <= room) return `${title}\n${body}`;
      const perLine = Math.floor(room / lines.length) - 1;
      // Keep the range suffix of each staged title, including middle rows.
      const content =
        perLine >= 24
          ? lines.map((line) => clip(line, perLine)).join("\n")
          : `〔中间部分省略〕${clip(body, room - 16)}`;
      return `${title}\n${content}`;
    })
    .join("\n\n");
}

export async function chronicleBrief(
  context: BriefContext,
  unitId: string,
  budget: number,
  extra: BriefSection[]
) {
  if (!context.job.chronicleSegments.some(({ id }) => id === unitId))
    throw new Error("编年段不存在。");
  const cards = await readChronicleCards(context.job, unitId, context.record);
  const chapters = cards.flatMap((c) => c.chapters);
  const title = `【${unitId} 剧情进展线】↳ 表示通读时暂归同一件事；按实际因果和阶段结果重新划分，章号只用于回查。`;
  const hint = timelineHint(context.chapters, chapters);
  const [digest, ...details] = chapterDigestSections(cards, "【章节备查】");
  const notes = supplements(extra, Math.floor(budget / 4));
  const evidence =
    context.job.mode === "story-blocks"
      ? ""
      : supplements(details, Math.floor(budget / 5));
  const base = [title, hint, notes, evidence].filter(Boolean).join("\n\n");
  const remaining = budget - briefTokens(base) - 2;
  const timeline = renderTimeline(chapters, remaining);
  const room = remaining - briefTokens(timeline);
  if (room < 0)
    throw new Error(
      "整合模型窗口不足以保留各章事件，请增大实际可用上下文或缩小拆解范围。"
    );
  const reference = room > 200 ? supplements([digest!], room) : "";
  return [title, timeline, hint, notes, evidence, reference]
    .filter(Boolean)
    .join("\n\n");
}
