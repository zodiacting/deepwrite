import { openingConflict } from "./fusionOpeningPeople";
import { FUSION_IDEA_LIMITS } from "@maomaoxiezuo/contracts/renderer";
import type { IncubatorSeed } from "../composables/fusionIncubatorContext";
import {
  chapterText,
  forIncubator,
  ledgerLines,
  trackFor,
  type ChapterBatch,
  type ChapterBook
} from "./fusionChapters";
import { growthSources } from "./fusionLineup";
import { lineupSeed } from "./fusionLineupDraft";
import type { reviewLineup } from "./fusionLineupReview";
import { excerptLabel } from "./fusionSerial";

type Review = ReturnType<typeof reviewLineup>;
export type TransferPart = {
  volume: number;
  from: number;
  to: number;
  chapters?: { first: number; last: number; start: number; closes: boolean };
  seed: IncubatorSeed;
};
// The ordinary transfer stays a single click. For long work, the picker shows
// the exact seed that will cross the boundary, not a new model summary.
export type TransferMenu = { single?: IncubatorSeed; parts: TransferPart[] };

function linkedArcs(review: Review, from: number, to: number) {
  const links = new Set<number>();
  for (const s of review.steps.slice(from - 1, to)) {
    for (const n of [
      ...growthSources(s),
      s.priorArc,
      s.weave?.relay,
      ...(s.weave?.arcs ?? [])
    ])
      if (n && n < s.n) links.add(n);
  }
  return links;
}
// Add only dated, completed records with an explicit link. Do not displace a
// chapter, the current ledger, or a setting to fit optional historical detail.
function withHistory(
  seed: IncubatorSeed,
  batches: ChapterBatch[],
  links: Set<number>,
  en: boolean,
  alreadyIncluded?: ChapterBatch
) {
  if (!seed.arc) return seed;
  const last = batches.at(-1);
  const history: string[] = [];
  let remaining = FUSION_IDEA_LIMITS.arc - seed.arc.length;
  for (let i = batches.length - 2; i >= 0; i--) {
    const b = batches[i]!;
    if (
      b === alreadyIncluded ||
      !b.closes ||
      !links.has(b.arc) ||
      b.arc === last?.arc
    )
      continue;
    const n = b.chapters.at(-1)!.n;
    const label = en
      ? `#${b.arc} · Ch. ${n} then, not current:`
      : `第${b.arc}段 · 第${n}章当时的账，不是现状：`;
    const block = [label, ...ledgerLines(b, en).slice(0, 3)].join("\n");
    if (block.length + 1 > remaining) continue;
    history.push(block);
    remaining -= block.length + 1;
  }
  return history.length
    ? { ...seed, arc: [...history.reverse(), seed.arc].join("\n") }
    : seed;
}
function carryBefore(prior: ChapterBatch[], links: Set<number>, en: boolean) {
  const last = prior.at(-1);
  if (!last) return [];
  const prev = last.chapters.at(-1)!;
  const lines = [
    en
      ? `Prior outline only · end of chapter ${prev.n}`
      : `前情（已排章纲，非正文）· 第${prev.n}章末`,
    `${prev.action} → ${prev.result}`,
    ...ledgerLines(last, en),
    (en ? "Pending hook, not a fact: " : "待接的钩子，不算已发生：") + prev.hook
  ];
  for (const b of prior) {
    if (b === last || !b.closes || !links.has(b.arc)) continue;
    const c = b.chapters.at(-1)!;
    lines.push(
      en
        ? `Earlier #${b.arc}, ch. ${c.n} then: ${c.result}`
        : `第${b.arc}段 · 第${c.n}章当时的结果：${c.result}`,
      (en ? "Action: " : "当时的行动：") + c.action
    );
  }
  return lines;
}

function outlineHeading(
  start: number,
  first: number,
  last: number,
  closes: boolean,
  en: boolean
) {
  const note =
    start > 1
      ? en
        ? `Trial from arc ${start}; local numbering. Earlier arcs skipped.`
        : `从第${start}段起试排，章号从本段起算，之前各段未排。`
      : "";
  return [
    excerptLabel(en),
    en ? `Ch. ${first}–${last}` : `第${first}～${last}章`,
    note,
    !closes && (en ? "Last arc still open." : "末段还没排完。")
  ]
    .filter(Boolean)
    .join(" ");
}

// Fit complete arcs first. Only if an individual arc is too long may it be
// divided at a round boundary. Never truncate a chapter, split its consequence
// from its action, or attach a later ledger to the end of an earlier range.
export function transferMenu(
  v: ChapterBook,
  review: Review,
  en: boolean
): TransferMenu {
  if (review.story !== v.story || review.issues.length) return { parts: [] };
  const { plan, start, story } = v;
  const whole = lineupSeed(plan, en, review);
  const track = trackFor(v);
  const batches = track?.batches ?? [];
  if (whole && !batches.length)
    return {
      single: plan.opening && start !== 1 ? { ...whole, hook: "" } : whole,
      parts: []
    };
  if (whole && start === 1) {
    const full = forIncubator(track, en);
    if (full)
      return {
        single: withHistory(
          {
            ...whole,
            ...openingConflict(plan, story, 1, story.units.length, en, batches),
            opening: full
          },
          batches,
          linkedArcs(review, 1, review.steps.length),
          en
        ),
        parts: []
      };
  }
  const parts: TransferPart[] = [];
  const volume = (n: number) => review.steps[n - 1]!.volume ?? 1;
  function make(
    from: number,
    to: number,
    rounds: ChapterBatch[]
  ): TransferPart | undefined {
    const a = rounds[0],
      z = rounds.at(-1);
    const chapters =
      a && z
        ? {
            first: a.chapters[0]!.n,
            last: z.chapters.at(-1)!.n,
            start,
            closes: z.closes
          }
        : undefined;
    const opening =
      chapters && track
        ? chapterText(
            { ...track, batches: rounds },
            en,
            outlineHeading(
              start,
              chapters.first,
              chapters.last,
              chapters.closes,
              en
            )
          )
        : undefined;
    if (opening && opening.length > FUSION_IDEA_LIMITS.opening) return;
    const links = linkedArcs(review, from, to);
    const prior = a ? batches.slice(0, batches.indexOf(a)) : [];
    const context = carryBefore(prior, links, en);
    const vol = plan.volumes?.[volume(from) - 2];
    if (!a && from > 1) {
      context.push(
        en
          ? "Previous plan, not completed chapters:"
          : "前情（仅方案，非已排章纲）："
      );
      for (const n of new Set([vol?.recall, from - 1, ...links]))
        if (n && n < from) {
          const u = story.units[n - 1]!;
          context.push(`#${n} ${u.scene} ${u.payoff}`);
        }
    }
    if (vol && from === vol.from)
      context.push(
        (en ? "Volume setup (plan): " : "本卷起因（方案）：") + vol.hook
      );
    const span = from === to ? String(from) : `${from}–${to}`;
    context.push(en ? `Plan · #${span}` : `第${span}段方案`);
    if (a) {
      for (const b of rounds)
        for (const m of b.landings ?? []) {
          const label =
            m.kind === "play"
              ? en
                ? "scene"
                : "场面"
              : en
                ? "tactic"
                : "借法";
          context.push(
            en
              ? `#${b.arc} ${label}: see ch. ${m.n}`
              : `第${b.arc}段${label}对照：第${m.n}章`
          );
        }
    }
    const seed = lineupSeed(plan, en, review, {
      from,
      to,
      context,
      skipOpening: start !== 1 || (a !== undefined && a.chapters[0]?.n !== 1),
      includeNext: to === story.units.length && (!z || z.closes)
    });
    if (seed)
      return {
        volume: volume(from),
        from,
        to,
        seed: opening
          ? withHistory(
              {
                ...seed,
                ...openingConflict(plan, story, from, to, en, rounds),
                opening
              },
              prior.concat(rounds),
              links,
              en,
              prior.at(-1)
            )
          : seed,
        ...(chapters ? { chapters } : {})
      };
  }
  function group(arcs: Map<number, ChapterBatch[]>) {
    const result: TransferPart[] = [];
    let pending: TransferPart | undefined,
      rounds: ChapterBatch[] = [];
    function flush() {
      if (pending) result.push(pending);
      pending = undefined;
      rounds = [];
    }
    for (const [n, rows] of arcs) {
      if (pending && pending.volume !== volume(n)) flush();
      if (pending) {
        const combined = make(pending.from, n, rounds.concat(rows));
        if (combined) {
          pending = combined;
          rounds.push(...rows);
          continue;
        }
        flush();
      }
      pending = make(n, n, rows);
      if (pending) {
        rounds = rows.slice();
        continue;
      }
      if (!rows.length) return;
      for (const row of rows) {
        const more = make(n, n, [...rounds, row]);
        if (more) {
          pending = more;
          rounds.push(row);
          continue;
        }
        flush();
        pending = make(n, n, [row]);
        if (!pending) return;
        rounds = [row];
      }
      flush();
    }
    flush();
    return result;
  }
  // A separate, explicit plan-only choice keeps every unwritten volume available.
  if (whole)
    parts.push({ volume: 1, from: 1, to: plan.units.length, seed: whole });
  else {
    const plans = group(new Map(review.steps.map((s) => [s.n, []])));
    if (!plans) return { parts: [] };
    parts.push(...plans);
  }
  if (batches.length) {
    const byArc = new Map<number, ChapterBatch[]>();
    for (const b of batches) {
      if (!byArc.has(b.arc)) byArc.set(b.arc, []);
      byArc.get(b.arc)!.push(b);
    }
    const selected = group(byArc);
    if (!selected) return { parts: [] };
    parts.push(...selected);
  }
  return { parts };
}
