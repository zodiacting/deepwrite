import type {
  LongBookSummary,
  LongWorkspaceIndexSnapshot
} from "@maomaoxiezuo/contracts";

type IndexedCharacter =
  | LongBookSummary["navigation"]["characters"][number]
  | LongWorkspaceIndexSnapshot["characters"][number];
type CharacterContinuity =
  LongWorkspaceIndexSnapshot["chapters"][number]["characterContinuity"][number];

/** Builds character and continuity indexes once for a navigation projection. */
export function createLongCharacterLookup(
  summary: LongBookSummary,
  index: LongWorkspaceIndexSnapshot
) {
  const indexedCharacters = index.characters?.length
    ? index.characters
    : summary.navigation.characters;
  const characterTypesById = new Map(
    index.characterTypes.map((characterType) => [
      characterType.id,
      characterType
    ])
  );
  const charactersByGroup = new Map<string, IndexedCharacter[]>();
  for (const character of indexedCharacters) {
    const group = charactersByGroup.get(character.group) ?? [];
    group.push(character);
    charactersByGroup.set(character.group, group);
  }
  for (const characters of charactersByGroup.values()) {
    characters.sort(
      (left, right) =>
        left.order - right.order || left.id.localeCompare(right.id)
    );
  }

  const volumeOrder = new Map(
    index.plot.volumes.map(({ id, order }) => [id, order] as const)
  );
  const chapterOrderById = new Map(
    [...index.plot.chapterCards]
      .sort(
        (left, right) =>
          (volumeOrder.get(left.volumeId) ?? Number.MAX_SAFE_INTEGER) -
            (volumeOrder.get(right.volumeId) ?? Number.MAX_SAFE_INTEGER) ||
          left.narrativeOrder - right.narrativeOrder ||
          left.id.localeCompare(right.id)
      )
      .map(({ id }, order) => [id, order] as const)
  );
  const chaptersByCardId = new Map<
    string,
    LongWorkspaceIndexSnapshot["chapters"][number]
  >();
  for (const chapter of index.chapters) {
    if (!chaptersByCardId.has(chapter.chapterCardId))
      chaptersByCardId.set(chapter.chapterCardId, chapter);
  }
  const orderedCommits = [...index.ledger.commits].sort(
    (left, right) =>
      (chapterOrderById.get(right.chapterCardId) ?? -1) -
        (chapterOrderById.get(left.chapterCardId) ?? -1) ||
      right.sequence - left.sequence ||
      right.id.localeCompare(left.id)
  );
  const continuityByCharacterId = new Map<
    string,
    {
      chapter: LongWorkspaceIndexSnapshot["chapters"][number];
      continuity: CharacterContinuity;
    }
  >();
  // This matches latestCommittedContinuityChapter's commit priority, but fills
  // every character's latest entry in one pass instead of sorting per row.
  for (const commit of orderedCommits) {
    const chapter = chaptersByCardId.get(commit.chapterCardId);
    if (!chapter || chapter.commitId !== commit.id) continue;
    for (const continuity of chapter.characterContinuity ?? []) {
      if (!continuityByCharacterId.has(continuity.characterId))
        continuityByCharacterId.set(continuity.characterId, {
          chapter,
          continuity
        });
    }
  }

  const characterFilesById = new Map<
    string,
    LongWorkspaceIndexSnapshot["characterFiles"][number]
  >();
  for (const entry of index.characterFiles) {
    if (!characterFilesById.has(entry.characterId))
      characterFilesById.set(entry.characterId, entry);
  }

  return {
    charactersByGroup,
    characterTypesById,
    charactersById: new Map(
      indexedCharacters.map((character) => [character.id, character])
    ),
    summaryCharactersById: new Map(
      summary.navigation.characters.map((character) => [
        character.id,
        character
      ])
    ),
    characterFilesById,
    characterTabsByGroup: new Map(
      [...charactersByGroup].map(([group, characters]) => [
        group,
        characters.map((character) => ({
          id: character.id,
          label: character.name
        }))
      ])
    ),
    continuityByCharacterId
  };
}

export type LongCharacterLookup = ReturnType<typeof createLongCharacterLookup>;
