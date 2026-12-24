import {
  latestCommittedContinuityChapter,
  type LongWorkspaceIndexSnapshot,
  type LongForeshadowingBeat
} from "@maomaoxiezuo/contracts";
import { optional } from "./drafting-context-preview";

/** Preview budgets use UTF-16 length too, matching the outer prompt renderer. */
function clip(text: string, cap: number): string {
  const clipped = text.slice(0, Math.max(0, cap));
  return clipped.replace(/[\uD800-\uDBFF]$/u, "");
}
function line(text: string, cap: number): string {
  return clip(text.replace(/\s+/gu, " ").trim(), cap);
}

type Index = LongWorkspaceIndexSnapshot;
type ReadState = (
  fileId: string,
  offset: number,
  maxCharacters: number
) => Promise<{ content: string }>;

function latestBatchCheckpoint(index: Index) {
  const commit = [...index.ledger.commits]
    .filter(({ mode }) => mode === "text_files_batch")
    .sort((left, right) => right.sequence - left.sequence)[0];
  if (!commit) return undefined;
  const chapterId = commit.checkpointChapterCardId ?? commit.chapterCardId;
  const chapter = index.chapters.find(
    (entry) => entry.chapterCardId === chapterId && entry.commitId === commit.id
  );
  return chapter ? { commit, chapter } : undefined;
}

function shouldReadBatchCheckpoint(
  index: Index,
  checkpoint: NonNullable<ReturnType<typeof latestBatchCheckpoint>>
): boolean {
  const projection = index.ledger.projection;
  if (!projection.latestHandoff) return true;
  if (projection.latestHandoff.commitId === checkpoint.commit.id) return false;
  const projectedSequence = index.ledger.commits.find(
    ({ id }) => id === projection.throughCommitId
  )?.sequence;
  return (
    projectedSequence === undefined ||
    checkpoint.commit.sequence > projectedSequence
  );
}

/** Private, partial Core reads never grant writing-tool read evidence. */
export async function draftingLongState(
  index: Index | undefined,
  chapterId: string,
  previews: { card?: string; prevTail?: string; activeTail?: string },
  read: ReadState,
  locale?: string
): Promise<string> {
  if (
    !index?.characters ||
    !index.plot ||
    !index.ledger?.projection ||
    !index.chapters
  )
    return "";
  const en = locale === "en-US";
  const chapter = index.plot.chapterCards.find(({ id }) => id === chapterId);
  if (!chapter) return "";
  const matches = (text: string) =>
    index.characters.filter((character) =>
      [character.name, ...character.aliases].some(
        (name) => name.trim() && text.includes(name)
      )
    );
  const selected = new Map(
    matches(previews.card ?? "").map((character) => [character.id, character])
  );
  if (selected.size < 2) {
    for (const character of matches(
      [previews.prevTail, previews.activeTail].filter(Boolean).join("\n")
    ))
      selected.set(character.id, character);
  }
  const groups = new Map(
    index.characterTypes?.map(({ id, order }) => [id, order])
  );
  const characters = [...selected.values()]
    .sort(
      (a, b) =>
        Number(b.group === "protagonist") - Number(a.group === "protagonist") ||
        (groups.get(a.group) ?? Infinity) - (groups.get(b.group) ?? Infinity) ||
        a.order - b.order ||
        a.id.localeCompare(b.id)
    )
    .slice(0, 3);
  const projection = index.ledger.projection;
  const batchCheckpoint = latestBatchCheckpoint(index);
  const batchCheckpointState =
    batchCheckpoint && shouldReadBatchCheckpoint(index, batchCheckpoint)
      ? await optional(async () => {
          const [handoff, characterState] = await Promise.all([
            read(batchCheckpoint.chapter.handoff.id, 0, 420),
            read(batchCheckpoint.chapter.characterState.id, 0, 420)
          ]);
          return {
            handoff: handoff.content,
            characterState: characterState.content
          };
        })
      : undefined;
  const facts = new Map(projection.facts.map((fact) => [fact.factId, fact]));
  const characterCards = await Promise.all(
    characters.map(async (character) => {
      const latest = latestCommittedContinuityChapter(index, (entry) =>
        entry.characterContinuity.some(
          ({ characterId }) => characterId === character.id
        )
      )?.characterContinuity.find(
        ({ characterId }) => characterId === character.id
      );
      const state = latest
        ? await optional(() => read(latest.currentState.id, 0, 280))
        : undefined;
      const relatedFacts = new Set(
        projection.knowledge
          .filter(
            (entry) =>
              entry.audienceType === "character" &&
              entry.audienceId === character.id
          )
          .map(({ factId }) => factId)
      );
      for (const fact of projection.facts)
        if (fact.subjectId === character.id) relatedFacts.add(fact.factId);
      const boundaries = projection.knowledge
        .filter(
          (entry) =>
            (entry.audienceType === "character" &&
              entry.audienceId === character.id) ||
            (entry.audienceType === "reader" && relatedFacts.has(entry.factId))
        )
        .sort(
          (a, b) =>
            Number(a.audienceType === "reader") -
            Number(b.audienceType === "reader")
        )
        .flatMap((entry) => {
          const fact = facts.get(entry.factId);
          if (!fact) return [];
          const audience =
            entry.audienceType === "reader"
              ? en
                ? "Reader"
                : "读者"
              : line(character.name, 30);
          return [
            `- ${audience} [${entry.level}]: ${line(fact.field, 24)}: ${line(fact.value, 65)}`
          ];
        })
        .slice(0, 2);
      if (!state?.content.trim() && !boundaries.length) return undefined;
      return {
        name: line(character.name, 35),
        state: state?.content ?? "",
        boundaries
      };
    })
  );
  const placementChapters = new Map(
    index.plot.narrativePlacements.map(({ id, chapterCardId }) => [
      id,
      chapterCardId
    ])
  );
  const rank = (beat: LongForeshadowingBeat) => {
    if (
      beat.chapterCardId === chapterId ||
      (beat.placementId &&
        placementChapters.get(beat.placementId) === chapterId)
    )
      return 0;
    if (beat.arcId && beat.arcId === chapter.primaryArcId) return 1;
    if (beat.volumeId === chapter.volumeId) return 2;
    return 3;
  };
  const threads = index.plot.foreshadowing
    .filter(({ status }) => status !== "resolved" && status !== "abandoned")
    .map((thread) => {
      const next = thread.beats
        .filter(({ status }) => status !== "committed")
        .sort((a, b) => rank(a) - rank(b) || a.order - b.order)[0];
      return { thread, next, rank: next ? rank(next) : 3 };
    })
    .filter(
      ({ thread, rank }) =>
        rank < 3 || thread.status === "open" || thread.status === "progressing"
    )
    .sort((a, b) => a.rank - b.rank || a.thread.id.localeCompare(b.thread.id))
    .slice(0, 4)
    .map(
      ({ thread, next }) =>
        `- ${line(thread.title, 28)}: ${line(thread.coreQuestion, 42)}${next ? `; ${next.type}: ${line(next.note, 40)}` : ""}`
    );
  const handoff = projection.latestHandoff;
  // Constraints precede the summary so a long recap cannot crowd them out.
  const carry = batchCheckpointState
    ? clip(
        [
          batchCheckpointState.characterState.trim()
            ? `${en ? "Checkpoint character state" : "检查点人物状态"}: ${line(batchCheckpointState.characterState, 220)}`
            : "",
          batchCheckpointState.handoff.trim()
            ? `${en ? "Checkpoint handoff" : "检查点交接"}: ${line(batchCheckpointState.handoff, 220)}`
            : ""
        ]
          .filter(Boolean)
          .join("\n"),
        500
      )
    : handoff
      ? clip(
          [
            handoff.mustCarry.length
              ? `${en ? "Carry" : "承接"}: ${line(handoff.mustCarry.slice(0, 2).join("; "), 120)}`
              : "",
            handoff.nextChapterConstraints.length
              ? `${en ? "Next" : "下章约束"}: ${line(handoff.nextChapterConstraints.slice(0, 2).join("; "), 120)}`
              : "",
            handoff.summary
              ? `${en ? "Summary" : "摘要"}: ${line(handoff.summary, 100)}`
              : ""
          ]
            .filter(Boolean)
            .join("\n"),
          300
        )
      : "";
  const cards = characterCards.filter((card) => card !== undefined);
  if (!cards.length && !threads.length && !carry) return "";
  const heading = en
    ? "[Scene State Card (Character States / Knowledge Boundaries / Pending Foreshadowing)]"
    : "【本章现场状态卡（人物状态 / 知情边界 / 待推进伏笔）】";
  const pending = threads.length
    ? `${en ? "Pending / Due Foreshadowing" : "待推进伏笔"}\n${threads.join("\n")}`
    : "";
  const handoffText = carry
    ? `${en ? "Latest Handoff" : "最新交接"}\n${carry}`
    : "";
  const stateHeading = cards.length
    ? en
      ? "Active Characters / Knowledge Boundaries"
      : "出场人物 / 知情边界"
    : "";
  const fixed = [heading, stateHeading, pending, handoffText]
    .filter(Boolean)
    .join("\n\n");
  const perCharacter = Math.floor(
    (1500 - fixed.length - cards.length * 2) / Math.max(cards.length, 1)
  );
  const states = cards.map(({ name, state, boundaries }) => {
    const knowledge = boundaries
      .map((text) => line(text, Math.min(100, Math.floor(perCharacter / 3))))
      .join("\n");
    const label = `- ${name}${en ? " / State: " : " / 状态："}`;
    return clip(
      [
        label +
          line(
            state,
            Math.min(
              280,
              Math.max(0, perCharacter - label.length - knowledge.length - 1)
            )
          ),
        knowledge
      ]
        .filter(Boolean)
        .join("\n"),
      perCharacter
    );
  });
  return clip(
    [heading, stateHeading, ...states, pending, handoffText]
      .filter(Boolean)
      .join("\n\n"),
    1500
  );
}
