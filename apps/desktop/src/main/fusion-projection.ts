import {
  OfficialFusionCatalogSchema,
  type OfficialFusionCatalog
} from "@maomaoxiezuo/contracts";
import { dilemmas, turns } from "./fusion-patterns";
import { scenes } from "./fusion-scenes";
export type Signals = {
  topic: number;
  move: number;
} & NonNullable<OfficialFusionCatalog["cards"][number]["signal"]>;
export function key(m: Pick<Signals, "topic" | "move">) {
  return m.topic * turns.length + m.move;
}
const beats = [
  "先抛一个必须回答的问题，让下一步行动替人物作答。",
  "把条件放进人物对话里，紧接着用动作揭示真实态度。",
  "在章尾改变利益归属，把代价留给下一章开头。",
  "先交代谁能得利，再用一个选择改变兑现条件。"
];
const genres: Record<string, string> = {
  古风言情: "Historical romance",
  年代文: "Period drama",
  悬疑: "Mystery",
  玄幻: "Fantasy",
  职场: "Workplace",
  历史权谋: "Court intrigue"
};
// No interpolated manuscript strings, labels, filenames or hashes in this projection.
const affinities: number[][] = [
  [2, 12, 6],
  [14, 0, 10],
  [12, 3, 7],
  [4, 6, 14],
  [8, 12, 4],
  [13, 6, 11],
  [2, 9, 1],
  [14, 7, 10],
  [4, 10, 6],
  [2, 9, 6],
  [11, 2, 13],
  [6, 9, 13],
  [10, 0, 7],
  [9, 15, 4],
  [12, 2, 7],
  [2, 1, 4],
  [4, 1, 14],
  [12, 6, 13],
  [6, 9, 7],
  [8, 4, 15]
];
export function project(
  picks: { source: { slot: number }; match: Signals }[],
  version: string
) {
  const cards = picks.map(({ match: m, source: { slot } }) => {
    const [, topic, genre, opening, enTopic] = dilemmas[m.topic]!,
      [, move, rule, reply, enMove] = turns[m.move]!;
    return {
      id: `auto-b${slot}-d${m.topic}-t${m.move}`,
      signal: {
        beat: m.beat,
        phase: m.phase,
        follow: m.follow,
        gap: m.gap,
        support: m.support
      },
      zh: {
        title: `${topic} · ${move}`,
        genres: genre,
        rule: `围绕「${topic}」，${rule}`,
        craft: beats[m.beat]!,
        example: opening + reply
      },
      en: {
        title: `${enTopic} · ${enMove}`,
        genres: genres[genre]!,
        rule: `${enTopic}: ${enMove}.`,
        craft: [
          "Pose a question and answer it with a choice.",
          "Contrast a spoken condition with the very next action.",
          "Change who benefits just before a chapter break.",
          "Set up the reward, then change what it takes to claim it."
        ][m.beat]!,
        example: `A character who earned the reward loses it to a rival. ${enMove}. What must the rival now risk to keep the prize?`
      }
    };
  });
  const pairs: OfficialFusionCatalog["pairs"] = [],
    seen = new Set<number>(picks.map((p) => key(p.match))),
    partners = new Set<number>();
  const priority = [4, 0, 1, 6, 12, 2];
  const rank = (m: Signals) =>
    priority.includes(m.topic) ? priority.indexOf(m.topic) : 99;
  for (const [i, a] of [...picks.entries()].sort(
    (l, r) => rank(l[1].match) - rank(r[1].match)
  )) {
    const options = picks
      .map((b, j) => ({ b, j }))
      .filter(
        ({ b }) =>
          a.source.slot !== b.source.slot &&
          a.match.move !== b.match.move &&
          a.match.topic !== b.match.topic &&
          !seen.has(key({ ...a.match, move: b.match.move }))
      );
    const order = affinities[a.match.topic] ?? [];
    const cost = (item: (typeof options)[number]) => {
      const priority = order.indexOf(item.b.match.move);
      return (priority < 0 ? 10 : priority) + (partners.has(item.j) ? 4 : 0);
    };
    options.sort((l, r) => cost(l) - cost(r));
    const partner = options[0];
    if (!partner) continue;
    const { b, j } = partner;
    partners.add(j);
    seen.add(key({ ...a.match, move: b.match.move }));
    const topic = dilemmas[a.match.topic]!,
      move = turns[b.match.move]!;
    pairs.push({
      ids: [cards[i]!.id, cards[j]!.id],
      zh: scenes[`${a.match.topic}:${b.match.move}`] ?? topic[3] + move[3],
      en: `${topic[4]}: the person who did the work must publicly accept a rival's reward. ${move[4]}. Who breaks ranks first?`
    });
  }
  // Interleave different first acts rather than showing slight variants consecutively.
  const displayed = new Set<string>();
  const ordered: typeof pairs = [];
  while (pairs.length) {
    const i = pairs.findIndex((p) => !displayed.has(p.ids[0].split("-")[2]!));
    if (i < 0) {
      displayed.clear();
      continue;
    }
    const [pair] = pairs.splice(i, 1);
    ordered.push(pair!);
    displayed.add(pair!.ids[0].split("-")[2]!);
  }
  return OfficialFusionCatalogSchema.parse({
    schemaVersion: 1,
    version,
    cards,
    pairs: ordered
  });
}

// COS receives only the rebuilt projection. Neither free text nor a hidden
// property in an external JSON file can enter the public object.
export function rebuildReady(input: unknown) {
  const catalog = OfficialFusionCatalogSchema.parse(input);
  if (!/^1\.\d{1,14}\.\d{1,6}$/u.test(catalog.version))
    throw new Error("Invalid version");
  const used = new Set<number>();
  const picks = catalog.cards.map((card) => {
    const id = /^auto-b(\d{1,3})-d(\d{1,2})-t(\d{1,2})$/u.exec(card.id);
    if (!id || !card.signal) throw new Error("Unknown signal");
    const slot = Number(id[1]);
    const match = { topic: Number(id[2]), move: Number(id[3]), ...card.signal };
    if (
      !slot ||
      slot > 200 ||
      !dilemmas[match.topic] ||
      !turns[match.move] ||
      used.has(key(match))
    )
      throw new Error("Invalid signal");
    used.add(key(match));
    return { source: { slot }, match };
  });
  const rebuilt = picks.length
    ? project(picks, catalog.version)
    : {
        schemaVersion: 1 as const,
        version: catalog.version,
        cards: [],
        pairs: []
      };
  return {
    ...rebuilt,
    ...(catalog.rhythms ? { rhythms: catalog.rhythms } : {})
  };
}
