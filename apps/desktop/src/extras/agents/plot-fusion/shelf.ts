import packed from "../../../../../../resources/creative-library/source-scenes.json?raw";
import { blockFor, digest } from "./block-identity";
type Step = { n: number; quote: string; event: string };
type Episode = { label: string; steps: Step[] };
type Book = {
  workId: string;
  title: string;
  chapters: number;
  traces?: Episode[];
  episodes?: Episode & { extra?: Episode[]; threads?: Episode[] };
  scenes: [
    string,
    string,
    number,
    string,
    number,
    number,
    number,
    number,
    ...unknown[]
  ][];
  words: string[];
};
const books = (JSON.parse(packed) as { books: Book[] }).books;
export function shelfSources() {
  return books.map((b) => ({
    kind: "shelf" as const,
    id: b.workId,
    title: b.title,
    chapterCount: b.chapters
  }));
}
function chapterLabel(orders: number[]) {
  const unique = [...new Set(orders)].sort((a, b) => a - b);
  if (unique.length === 1) return `第${unique[0]}章 · 共1章`;
  const consecutive = unique.every(
    (n, i) => i === 0 || n === unique[i - 1]! + 1
  );
  if (consecutive)
    return `第${unique[0]}–${unique.at(-1)}章 · 共${unique.length}章`;
  if (unique.length <= 5)
    return `第${unique.join("、")}章 · 跨${unique.length}章`;
  return `第${unique.slice(0, 4).join("、")}…${unique.at(-1)}章 · 跨${unique.length}章`;
}
export function shelfBlocks(workId: string) {
  const b = books.find((b) => b.workId === workId);
  if (!b) throw new Error("内置来源不存在。");
  const data = b.episodes;
  const rows: Array<{
    label: string;
    steps: Step[];
    kind: "reviewed-episode" | "reviewed-arc" | "reviewed-scene";
  }> = [
    ...(data
      ? [data, ...(data.extra ?? []), ...(data.threads ?? [])].map((row) => ({
          ...row,
          kind: "reviewed-episode" as const
        }))
      : []),
    ...(b.traces ?? []).map((row) => ({
      ...row,
      kind: "reviewed-arc" as const
    }))
  ];
  for (const scene of b.scenes) {
    const words = [scene[4], scene[5], scene[6]]
      .map((index) => b.words[index])
      .filter((text): text is string => Boolean(text?.trim()));
    rows.push({
      label: `${scene[1]}${scene[9] ? ` · ${scene[9]}` : ""}`,
      steps: [{ n: scene[7], quote: scene[3], event: words.join("\n") }],
      kind: "reviewed-scene"
    });
  }
  const kindRank = {
    "reviewed-episode": 0,
    "reviewed-arc": 1,
    "reviewed-scene": 2
  };
  return rows
    .map(({ label, steps: unsortedSteps, kind }) => {
      const steps = [...unsortedSteps].sort((a, c) => a.n - c.n);
      const orders = steps.map((step) => step.n);
      const passages = steps.map((step) => `第${step.n}章节选：${step.quote}`);
      const episodeKey = digest(JSON.stringify([label, passages]));
      const summary = steps
        .map((step) => step.event)
        .filter((event) => event?.trim())
        .join("\n");
      const block = blockFor(
        {
          kind: "shelf",
          workId,
          title: b.title,
          episodeKey,
          chapterLabel: chapterLabel(orders),
          passages
        },
        label,
        summary,
        passages.join("\n")
      );
      return {
        block,
        minChapter: Math.min(...orders),
        maxChapter: Math.max(...orders),
        kind,
        title: label
      };
    })
    .sort(
      (a, c) =>
        a.minChapter - c.minChapter ||
        a.maxChapter - c.maxChapter ||
        kindRank[a.kind] - kindRank[c.kind] ||
        a.title.localeCompare(c.title, "zh-CN")
    )
    .map(({ block }) => block);
}
