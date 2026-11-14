import type {
  LongBookSummary,
  LongWorkspaceIndexSnapshot
} from "@maomaoxiezuo/contracts";
import type { ResourceTreeNode } from "../types/workspace";
import { createLongChapterLookup } from "../types/longIndexedChapter";
import { createLongPlotLookup } from "../types/longIndexedPlot";
import { createLongCharacterLookup } from "../types/longIndexedCharacter";
import { createLongWorldbuildingLookup } from "../types/longIndexedWorldbuilding";
import {
  reconcileLongWorkspaceSelection,
  type LongWorkspaceSelection
} from "../types/longWorkspace";
import { projectLongWorkspaceNavigation } from "./longWorkspaceResourceTree";

/** File revisions and prose/plot summaries do not change the visible directory. */
const navigationKeys = new WeakMap<
  LongBookSummary,
  WeakMap<LongWorkspaceIndexSnapshot, string>
>();
const emptyIndexKeys = new WeakMap<LongBookSummary, string>();

function navigationKey(
  book: LongBookSummary,
  index?: LongWorkspaceIndexSnapshot | null
) {
  if (!index) {
    const cached = emptyIndexKeys.get(book);
    if (cached) return cached;
    const key = JSON.stringify([
      book.title,
      { ...book.navigation, updatedAt: undefined },
      null
    ]);
    emptyIndexKeys.set(book, key);
    return key;
  }
  let keysForBook = navigationKeys.get(book);
  if (!keysForBook) {
    keysForBook = new WeakMap<LongWorkspaceIndexSnapshot, string>();
    navigationKeys.set(book, keysForBook);
  }
  const cached = keysForBook.get(index);
  if (cached) return cached;
  const navigation = { ...book.navigation, updatedAt: undefined };
  const key = JSON.stringify([
    book.title,
    navigation,
    index
      ? {
          settings: index.featureSettings,
          world: index.worldbuilding.map((category) => [
            category.id,
            category.format,
            category.format === "list"
              ? category.items.map(({ id, title, order }) => [id, title, order])
              : [],
            category.format === "list"
              ? category.overview?.id
              : category.file.id
          ]),
          characters: index.characterFiles.map(
            ({ characterId }) => characterId
          ),
          chapters: index.chapters.map((chapter) => [
            chapter.chapterCardId,
            chapter.bodyStatus,
            chapter.commitId,
            chapter.body.id,
            chapter.characterState.id,
            chapter.handoff.id,
            chapter.foreshadowingChanges.id,
            chapter.worldReveals?.id,
            chapter.characterContinuity.map(
              ({ characterId, currentState, history }) => [
                characterId,
                currentState.id,
                history.id
              ]
            )
          ]),
          commits: index.ledger.commits
        }
      : null
  ]);
  keysForBook.set(index, key);
  return key;
}

/** Owned by one workspace tree; deleted books release their nodes and snapshots. */
export function createLongWorkspaceNavigationCache() {
  const entries = new Map<
    string,
    {
      key: string;
      language: string;
      catalog: unknown;
      nodes: ResourceTreeNode[];
      book: LongBookSummary;
      index: LongWorkspaceIndexSnapshot | null;
      chapterLookup: ReturnType<typeof createLongChapterLookup> | undefined;
      plotLookup: ReturnType<typeof createLongPlotLookup> | undefined;
      characterLookup: ReturnType<typeof createLongCharacterLookup> | undefined;
      worldbuildingLookup:
        ReturnType<typeof createLongWorldbuildingLookup> | undefined;
      resolved: Map<string, LongWorkspaceSelection>;
    }
  >();

  return {
    retain(ids: ReadonlySet<string>) {
      for (const id of entries.keys()) if (!ids.has(id)) entries.delete(id);
    },
    project(
      book: LongBookSummary,
      index: LongWorkspaceIndexSnapshot | null,
      language: string,
      catalog?: unknown
    ) {
      const previous = entries.get(book.id);
      if (
        previous?.book === book &&
        previous?.index === index &&
        previous.language === language &&
        previous.catalog === catalog
      ) {
        return previous.nodes;
      }
      const key = navigationKey(book, index);
      if (
        previous?.key === key &&
        previous.language === language &&
        previous.catalog === catalog
      ) {
        previous.book = book;
        previous.index = index;
        previous.chapterLookup = undefined;
        previous.plotLookup = undefined;
        previous.characterLookup = undefined;
        previous.worldbuildingLookup = undefined;
        previous.resolved.clear();
        return previous.nodes;
      }
      const chapterLookup = index
        ? createLongChapterLookup(book, index)
        : undefined;
      const plotLookup = index ? createLongPlotLookup(book, index) : undefined;
      const characterLookup = index
        ? createLongCharacterLookup(book, index)
        : undefined;
      const worldbuildingLookup = index
        ? createLongWorldbuildingLookup(index)
        : undefined;
      const entry = {
        key,
        language,
        catalog,
        nodes: projectLongWorkspaceNavigation(
          book,
          index,
          chapterLookup,
          plotLookup,
          characterLookup,
          worldbuildingLookup
        ),
        book,
        index,
        chapterLookup,
        plotLookup,
        characterLookup,
        worldbuildingLookup,
        resolved: new Map<string, LongWorkspaceSelection>()
      };
      function bind(nodes: ResourceTreeNode[]) {
        for (const node of nodes) {
          const requested = node.longWorkspaceSelection;
          if (requested) {
            // Navigation keeps its identity; opening it resolves current files,
            // permissions and tabs against the most recent authoritative index.
            entry.resolved.set(node.id, requested);
            Object.defineProperty(node, "longWorkspaceSelection", {
              enumerable: true,
              get() {
                let resolved = entry.resolved.get(node.id);
                if (!resolved) {
                  resolved = requested;
                  if (entry.index) {
                    const needsChapterLookup =
                      requested.key.startsWith("chapter:") ||
                      requested.key.startsWith("continuity:") ||
                      requested.key.startsWith("plot-design:chapter-cards:") ||
                      requested.key.startsWith("ledger:");
                    const needsPlotLookup = requested.key.startsWith(
                      "plot-design:plot-points:"
                    );
                    const needsCharacterLookup =
                      requested.key.startsWith("character-group:") ||
                      requested.key.startsWith("character:");
                    const needsWorldbuildingLookup =
                      requested.key.startsWith("worldbuilding:");
                    if (needsChapterLookup)
                      entry.chapterLookup ??= createLongChapterLookup(
                        entry.book,
                        entry.index
                      );
                    if (needsPlotLookup)
                      entry.plotLookup ??= createLongPlotLookup(
                        entry.book,
                        entry.index
                      );
                    if (needsCharacterLookup)
                      entry.characterLookup ??= createLongCharacterLookup(
                        entry.book,
                        entry.index
                      );
                    if (needsWorldbuildingLookup)
                      entry.worldbuildingLookup ??=
                        createLongWorldbuildingLookup(entry.index);
                    resolved = requested.key.startsWith("root:")
                      ? {
                          ...requested,
                          breadcrumbs: [
                            entry.book.title,
                            ...requested.breadcrumbs.slice(1)
                          ],
                          files: []
                        }
                      : (reconcileLongWorkspaceSelection(
                          entry.book,
                          entry.index,
                          requested,
                          entry.chapterLookup,
                          entry.plotLookup,
                          entry.characterLookup,
                          entry.worldbuildingLookup
                        ) ?? requested);
                  }
                  entry.resolved.set(node.id, resolved);
                }
                return resolved;
              }
            });
          }
          if (node.children) bind(node.children);
        }
      }
      bind(entry.nodes);
      entries.set(book.id, entry);
      return entry.nodes;
    }
  };
}
