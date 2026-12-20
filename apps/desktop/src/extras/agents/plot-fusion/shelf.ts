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
export function shelfBlocks(workId: string) {
  const b = books.find((b) => b.workId === workId);
  if (!b) throw new Error("内置来源不存在。");
  const data = b.episodes;
  const rows: Episode[] = [
    ...(data ? [data, ...(data.extra ?? []), ...(data.threads ?? [])] : []),
    ...(b.traces ?? [])
  ];
  // Bundled material contains verified excerpts, never reconstruct missing chapters.
  for (const scene of b.scenes)
    rows.push({
      label: scene[1],
      steps: [{ n: scene[7], quote: scene[3], event: b.words[scene[4]]! }]
    });
  return rows.map(({ label, steps }) => {
    const passages = steps.map((s) => `第${s.n}章节选：${s.quote}`);
    const episodeKey = digest(JSON.stringify([label, passages]));
    return blockFor(
      {
        kind: "shelf",
        workId,
        title: b.title,
        episodeKey,
        chapterLabel: steps.map((s) => `第${s.n}章`).join("、"),
        passages
      },
      label,
      steps.map((s) => s.event).join("\n"),
      passages.join("\n")
    );
  });
}
