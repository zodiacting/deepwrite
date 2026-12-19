import { currentSample } from "./fusionOpeningSample";
import { openingPerson } from "./fusionOpeningPeople";
import {
  episodeMove,
  episodesForBook,
  validWeaves,
  weaveAt,
  weaveCue,
  weavePhase
} from "./fusionEpisodes";
import { actionIndex } from "./fusionContest";
import { sourceShelf, witnessById } from "./fusionCases";
import {
  entriesFor,
  deviceConflict,
  openingDevice,
  openingFor,
  openingMove,
  maxUnits,
  volumeLimit,
  type Volume,
  modes,
  type Lineup,
  type Mode
} from "./fusionLineup";
import {
  chapterJob,
  chapterBasis,
  readBatch,
  trackFor,
  type ChapterBook
} from "./fusionChapters";
import { validateLineup, reviewLineup } from "./fusionLineupReview";
import { chapterLandings, currentLandings } from "./fusionLandings";
import { settingKinds } from "./fusionInheritance";
import { keepLimit } from "./fusionSerial";
import { pairFor, samePair, validPairs, type Move } from "./fusionPairs";
import { chapterPace, pairSource, routeFor, runMoves } from "./fusionRuns";
import { playbooks } from "./fusionPlaybooks";

const format = "maomaoxiezuo.serial-outline";
export const maxCheckpointBytes = 4 * 1024 * 1024;
function fileVersion(plan: Lineup) {
  if (plan.opening) return plan.units.some((u) => u.device) ? 8 : 7;
  if (plan.units.some((u) => u.bridge?.weave)) {
    // Earlier clients replay early finishes, but cannot replay a shifted
    // mid-arc cue. Fail closed there, even if the thread hasn't started yet.
    const { rhythm, ...prior } = plan;
    if (
      rhythm &&
      plan.units.some((_, i) => {
        const w = weaveAt(plan.units, i);
        if (!w) return false;
        const legacy = chapterPace(prior, i + 1);
        return (
          weaveCue(w, legacy.rounds) !==
          weaveCue(w, chapterPace(plan, i + 1).rounds)
        );
      })
    )
      return 6;
    return 5;
  }
  if (plan.volumes?.length) return 4;
  if (plan.units.some((u) => u.bridge?.episode)) return 3;
  return plan.units.some((u) => u.bridge?.pair) ? 2 : 1;
}
// Tie saved rounds to the chosen source and phase, not just an arc number.
// Detect accidental edits to the schedule, not malicious rewriting of both sides.
function beatKey(plan: Lineup, arc: number, part: number, closes: boolean) {
  const w = weaveAt(plan.units, arc - 1);
  if (!w) return;
  const source = plan.units[arc - 1]!.bridge!;
  const phase = weavePhase(w, chapterPace(plan, arc).rounds, part, closes);
  return [source.book, source.to, w.beat, phase].join(":");
}
// A portable copy of ONE visible version and starting point, not the app's
// account data or a serialized reactive graph. Never embed source passages.
export function checkpoint(v: ChapterBook) {
  const { plan, story, start } = v;
  const person = openingPerson(plan, story);
  const sample = currentSample(story);
  const landings = currentLandings(story);
  const { title, synopsis, hook, next, units, anchors } = story;
  return {
    format,
    // Never silently collapse linked arcs or several ordered rounds to a single move.
    version: fileVersion(plan),
    shelf: sourceShelf.version,
    plan: {
      ...plan,
      units: plan.units.map(({ entry, ...u }) => ({ ...u, entry: entry.id }))
    },
    story: {
      ...(person ? { returning: person.who } : {}),
      ...(sample ? { sample: { text: sample.text, basis: sample.basis } } : {}),
      title,
      synopsis,
      hook,
      next,
      units,
      anchors,
      ...(landings.length ? { landings } : {}),
      genre: entriesFor(plan.book)[0]!.genre
    },
    start,
    batches: (trackFor(v)?.batches ?? []).map(
      ({ arc, part, closes, chapters, ledger, landings }) => ({
        ...(landings?.length ? { landings } : {}),
        arc,
        part,
        closes,
        ...(plan.units[arc - 1]!.bridge?.weave
          ? { beat: beatKey(plan, arc, part, closes) }
          : {}),
        chapters,
        ledger
      })
    )
  };
}
function check(ok: unknown): asserts ok {
  if (!ok) throw Error("Invalid outline");
}
function text(s: unknown, max: number) {
  check(typeof s === "string" && s.length <= max);
  return s;
}
function record(value: unknown) {
  check(!!value && typeof value === "object" && !Array.isArray(value));
  return value as Record<string, unknown>;
}
const catalog = new Map(sourceShelf.cases.map((c) => [c.id, c]));
// These are additive, ordered editions. Lexical ordering would put 1.10 before 1.9.
const editions = [
  "1.6.0",
  "1.7.0",
  "1.8.0",
  "1.9.0",
  "1.10.0",
  "1.11.0",
  "1.12.0",
  "1.13.0",
  "1.14.0",
  "1.15.0",
  "1.15.1",
  "1.16.0",
  "1.17.0"
];
function parsePlan(value: unknown, edition: number): Lineup {
  const input = record(value);
  const book = text(input.book, 100);
  check(
    input.opening === undefined ||
      (input.opening === true && edition >= editions.indexOf("1.17.0"))
  );
  check(
    entriesFor(book).length &&
      Array.isArray(input.settings) &&
      input.settings.length === settingKinds.length
  );
  const settings = input.settings.map((v, i) => {
    const s = record(v);
    const kind = settingKinds[i]!;
    check(s.kind === kind && typeof s.locked === "boolean");
    const value = text(s.value, 72);
    check(!s.locked || (!input.opening && value.trim()));
    return { kind, locked: s.locked, value };
  });
  check(
    Array.isArray(input.units) &&
      input.units.length >= 2 &&
      input.units.length <=
        maxUnits + (input.volumes === undefined ? 0 : 3 * (volumeLimit - 1))
  );
  const sources = new Set<string>();
  const slots = new Set<number>();
  const added = new Set<string>();
  const units = input.units.map((v, i) => {
    const u = record(v);
    const key = text(u.entry, 160);
    const entry =
      catalog.get(key) ?? (input.opening ? witnessById(key) : undefined);
    const mode = u.mode as Mode;
    check(
      entry &&
        modes.includes(mode) &&
        typeof u.variation === "number" &&
        Number.isInteger(u.variation) &&
        u.variation >= 0 &&
        u.variation <= 3
    );
    const slot = u.slot;
    const leadSegment = u.leadSegment;
    const device = u.device === undefined ? undefined : text(u.device, 120);
    if (device !== undefined) {
      const selected = openingDevice(book, device);
      check(
        input.opening &&
          !u.onlyMove &&
          selected &&
          !sources.has(selected.entry.workId)
      );
      sources.add(selected.entry.workId);
    }
    if (input.opening) {
      check(
        !u.keep &&
          slot === undefined &&
          openingFor(entry.workId).segments.has(entry.origin!.chapterIndex)
      );
      if (!u.onlyMove) {
        const original = openingFor(book).moves.find(
          (m) => m.entry.origin!.chapterIndex === leadSegment
        );
        check(
          original &&
            (entry.workId === book
              ? original.entry.id === entry.id
              : !!openingMove(entry)) &&
            !u.bridge &&
            mode === "B" &&
            !u.variation &&
            typeof leadSegment === "number" &&
            !slots.has(leadSegment)
        );
        slots.add(leadSegment);
      }
    }
    check(leadSegment === undefined || (input.opening === true && !u.onlyMove));
    if (slot !== undefined) {
      check(
        typeof slot === "number" &&
          Number.isInteger(slot) &&
          playbooks[book]?.path?.[slot] &&
          !slots.has(slot)
      );
      slots.add(slot);
    }
    check(
      u.onlyMove === undefined ||
        (u.onlyMove === true && u.bridge !== undefined && slot === undefined)
    );
    let bridge: Move | undefined;
    if (u.bridge !== undefined) {
      const ref = record(u.bridge);
      const source = text(ref.book, 100),
        move = text(ref.move, 320);
      check(ref.weave === undefined || ref.episode === true);
      if (ref.episode !== undefined) {
        check(ref.episode === true && ref.pair === undefined);
        const e = episodesForBook(source).find((e) => e.to === ref.to);
        const part = ref.weave;
        check(
          part === undefined ||
            (typeof part === "number" &&
              Number.isInteger(part) &&
              part >= 1 &&
              e?.thread &&
              part <= e.steps.length &&
              !u.onlyMove)
        );
        const key = `episode:${source}:${ref.to}:${part ?? 0}`;
        check(
          e &&
            editions.indexOf(e.since) >= 0 &&
            editions.indexOf(e.since) <= edition &&
            !added.has(key)
        );
        added.add(key);
        bridge =
          part === undefined
            ? episodeMove(source, e)
            : {
                book: source,
                to: e.to,
                episode: true,
                weave: part,
                move: e.steps[part - 1]!.act
              };
        check(
          move === bridge.move &&
            (!u.onlyMove ||
              entry.id ===
                entriesFor(source).find((c) => c.origin!.chapterIndex === e.to)
                  ?.id)
        );
      } else if (ref.pair !== undefined) {
        const { from, part } = record(ref.pair);
        check(
          typeof from === "number" &&
            typeof ref.to === "number" &&
            (part === 1 || part === 2)
        );
        bridge = { book: source, to: ref.to, move, pair: { from, part } };
        const pair = pairFor(bridge);
        check(
          pair &&
            move === (part === 1 ? pair[3] : pair[4]) &&
            (!u.onlyMove || pairSource(bridge)?.id === entry.id)
        );
      } else {
        const row = routeFor(source).find((r) => r.to === ref.to);
        check(row && runMoves(row).includes(move));
        if (u.onlyMove) {
          const key = `${source}:${row.to}`;
          check(
            !added.has(key) &&
              row.move === move &&
              row.anchor === entry.origin?.chapterIndex &&
              entry.workId === source
          );
          added.add(key);
        }
        bridge = { book: source, to: row.to, move };
      }
    }
    return {
      id: i + 1,
      entry,
      mode,
      variation: u.variation,
      ...(device ? { device } : {}),
      keep: text(u.keep, keepLimit),
      gain: text(u.gain, 80),
      need: text(u.need, 256),
      note: text(u.note, 160),
      ...(typeof leadSegment === "number" ? { leadSegment } : {}),
      ...(slot !== undefined ? { slot } : {}),
      ...(u.onlyMove ? { onlyMove: true as const } : {}),
      ...(bridge ? { bridge } : {})
    };
  });
  const volumes: Volume[] = [];
  if (input.volumes !== undefined) {
    check(
      Array.isArray(input.volumes) &&
        input.volumes.length > 0 &&
        input.volumes.length < volumeLimit
    );
    let end = units.length;
    for (const item of [...input.volumes].reverse()) {
      const { from, recall, hook } = record(item);
      check(
        typeof from === "number" &&
          Number.isInteger(from) &&
          from >= 3 &&
          (end - from === 1 || end - from === 2)
      );
      check(
        typeof recall === "number" &&
          Number.isInteger(recall) &&
          recall >= 1 &&
          recall < from - 1
      );
      const group = units.slice(from - 1, end);
      const a = group[0]!.bridge,
        z = group.at(-1)!.bridge;
      check(
        a?.pair?.part === 1 &&
          z?.pair?.part === 2 &&
          samePair(a, z) &&
          (group.length === 2 || group[1]?.bridge?.episode)
      );
      check(
        group.every(
          (u) =>
            u.onlyMove &&
            u.mode === units[from - 2]!.mode &&
            !u.variation &&
            !u.keep &&
            !u.gain &&
            !u.need &&
            !u.note
        )
      );
      check(text(hook, 300).trim());
      volumes.unshift({ from, recall, hook: hook as string });
      end = from - 1;
    }
    check(end <= maxUnits);
  }
  const loop = text(input.loop, 180);
  if (input.opening) {
    const head = units.slice(
      0,
      volumes[0] ? volumes[0].from - 1 : units.length
    );
    check(
      head.every(
        (u, i) =>
          !u.onlyMove &&
          !!u.gain.trim() &&
          u.need === (head[i - 1]?.gain.trim() ?? "")
      )
    );
    check(
      units.every(
        ({ bridge: b }) =>
          !b ||
          (b.pair
            ? openingFor(b.book).segments.has(b.pair.from) &&
              openingFor(b.book).segments.has(b.to)
            : b.episode &&
              episodesForBook(b.book)
                .find((e) => e.to === b.to)
                ?.steps.every((s) => openingFor(b.book).segments.has(s.n)))
      )
    );
  }
  check(loop.trim());
  // The shelf versions source material, not the pacing of the new novel.
  check(input.rhythm === undefined || input.rhythm === "choices");
  return {
    ...(input.opening === true ? { opening: true as const } : {}),
    ...(input.rhythm === "choices" ? { rhythm: input.rhythm } : {}),
    book,
    units,
    ...(volumes.length ? { volumes } : {}),
    settings,
    loop,
    direction: text(input.direction, 320),
    reward: text(input.reward, 160),
    keep: text(input.keep, keepLimit)
  };
}
// A file cannot approve a paraphrased lock, select a model or inject a raw
// catalogue entry. Rebuild the author-visible version and replay every batch.
export function readCheckpoint(raw: string, model: string) {
  check(
    raw.length <= maxCheckpointBytes &&
      new TextEncoder().encode(raw).byteLength <= maxCheckpointBytes
  );
  const data = record(JSON.parse(raw));
  check(data.format === format && typeof data.shelf === "string");
  const edition = editions.indexOf(data.shelf);
  check(
    edition >= 0 &&
      edition <= editions.indexOf(sourceShelf.version) &&
      (edition >= 2 ||
        data.version === 1 ||
        (edition === 1 && data.version === 2))
  );
  const plan = parsePlan(data.plan, edition);
  check(
    !deviceConflict(plan) &&
      validPairs(plan.units) &&
      validWeaves(plan.units) &&
      data.version === fileVersion(plan)
  );
  const story = validateLineup(data.story, plan);
  check(
    !("error" in story) &&
      reviewLineup(plan, story).issues.every((i) => i.key === "lockIssue")
  );
  const start = data.start;
  check(
    typeof start === "number" &&
      Number.isInteger(start) &&
      start > 0 &&
      start <= plan.units.length
  );
  check(
    Array.isArray(data.batches) &&
      data.batches.length <= 256 + 24 * (plan.volumes?.length ?? 0)
  );
  const v: ChapterBook & { model: string } = {
    plan,
    story,
    model,
    start,
    tracks: []
  };
  if (!data.batches.length) return v;
  const track = {
    basis: chapterBasis(story),
    start,
    batches: [] as ChapterBook["tracks"][number]["batches"]
  };
  v.tracks.push(track);
  const history = actionIndex();
  for (const batch of data.batches) {
    const b = record(batch);
    check(typeof b.closes === "boolean");
    v.finishNow = b.closes;
    v.more = !b.closes;
    // Replay validates the file; no prompt will be sent or selections restored.
    const job = chapterJob(v, false, "off");
    check(
      job && b.arc === job.arc && b.part === job.part && b.closes === job.closes
    );
    check(b.beat === beatKey(plan, job.arc, job.part, job.closes));
    const result = readBatch(
      JSON.stringify({
        genre: job.genre,
        arc: b.arc,
        chapters: b.chapters,
        ledger: b.ledger
      }),
      job,
      v,
      model,
      history
    );
    check(typeof result !== "string" && !result.absent.length);
    const pointers = chapterLandings(b.landings, job, result.chapters);
    if (pointers.length) result.landings = pointers;
    track.batches.push(result);
  }
  v.finishNow = false;
  v.more = false;
  return v;
}
