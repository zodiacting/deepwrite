import { afterEach, expect, it } from "vitest";
import { createLongWorkspaceNavigationSnapshot } from "@maomaoxiezuo/contracts";
import { setAppLanguage } from "../i18n";
import {
  createLongChapterSelection,
  nextWritableLongChapterId
} from "../types/longWorkspace";
import { createLongChapterLookup } from "../types/longIndexedChapter";
import type { ResourceTreeNode } from "../types/workspace";
import { projectLongWorkspaceNavigation } from "./longWorkspaceResourceTree";
import { createLongWorkspaceNavigationCache } from "./longWorkspaceNavigationCache";
import { longWorkspaceScaleFixture } from "./longWorkspaceScale.test-support";

afterEach(() => setAppLanguage("zh-CN", "zh-CN"));
const flatten = (nodes: ResourceTreeNode[]): ResourceTreeNode[] =>
  nodes.flatMap((node) => [node, ...flatten(node.children ?? [])]);

it.each([800, 1200, 3000])(
  "%i imported chapters project with a bounded number of status reads",
  (count) => {
    const { book, index } = longWorkspaceScaleFixture(count);
    index.featureSettings.plotItemLayout = "left-tree";
    let reads = 0;
    for (const chapter of index.chapters)
      Object.defineProperty(chapter, "bodyStatus", {
        enumerable: true,
        get() {
          reads++;
          return "written";
        }
      });
    const nodes = flatten(projectLongWorkspaceNavigation(book, index));
    const chapters = nodes.filter((node) =>
      node.longWorkspaceSelection?.key.startsWith("chapter:")
    );
    expect(chapters).toHaveLength(count);
    expect(reads).toBeLessThan(count * 8);
    for (const node of [chapters[0]!, chapters.at(-1)!]) {
      expect(JSON.stringify(node.longWorkspaceSelection)).toBe(
        JSON.stringify(
          createLongChapterSelection(
            book,
            index,
            node.longWorkspaceSelection!.chapterCardId!
          )
        )
      );
      expect(node.badge).toBe("待提交");
    }
    const cards = nodes.filter(
      (node) => node.longTreeItem?.kind === "chapter-card"
    );
    expect(cards[0]!.longWorkspaceSelection!.chapterCardTabs).toBe(
      cards.at(-1)!.longWorkspaceSelection!.chapterCardTabs
    );
  }
);

it("projects plot-point rows with linear arc and story-plot reads", () => {
  const { book, index } = longWorkspaceScaleFixture(1);
  const plotPointCount = 800;
  const arcs = Array.from({ length: plotPointCount }, (_, i) => ({
    id: `arc_scale_${i + 1}`,
    volumeId: "volume_one",
    title: `剧情点 ${i + 1}`,
    order: i + 1,
    summary: "",
    outline: ""
  }));
  index.plot.arcs = arcs;
  index.plot.storyPlots = Array.from({ length: plotPointCount * 3 }, (_, i) => {
    const id = `storyplot_scale_${i + 1}`;
    return {
      id,
      arcId: arcs[i % plotPointCount]!.id,
      title: `情节 ${i + 1}`,
      order: Math.floor(i / plotPointCount) + 1,
      file: {
        id: `file_${id}:body`,
        path: `long/story-plots/${id}/body.md`,
        updatedAt: index.updatedAt
      }
    };
  });
  book.navigation.arcs = arcs.map(({ id, volumeId, title, order }) => ({
    id,
    volumeId,
    title,
    order
  }));
  index.featureSettings.plotItemLayout = "left-tree";

  let arcVolumeReads = 0;
  for (const arc of arcs) {
    Object.defineProperty(arc, "volumeId", {
      enumerable: true,
      get() {
        arcVolumeReads += 1;
        return "volume_one";
      }
    });
  }
  let storyPlotArcReads = 0;
  for (const [i, storyPlot] of (index.plot.storyPlots ?? []).entries()) {
    const arcId = arcs[i % plotPointCount]!.id;
    Object.defineProperty(storyPlot, "arcId", {
      enumerable: true,
      get() {
        storyPlotArcReads += 1;
        return arcId;
      }
    });
  }

  const cache = createLongWorkspaceNavigationCache();
  const nodes = flatten(cache.project(book, index, "zh-CN"));
  const plotPointNodes = nodes.filter(
    (node) => node.longTreeItem?.kind === "plot-point"
  );

  expect(plotPointNodes).toHaveLength(plotPointCount);
  expect(arcVolumeReads).toBeLessThan(plotPointCount * 3);
  expect(storyPlotArcReads).toBeLessThanOrEqual(plotPointCount * 3);
  expect(
    plotPointNodes
      .at(-1)!
      .longWorkspaceSelection!.storyPlots?.map(({ id }) => id)
  ).toEqual([
    `storyplot_scale_${plotPointCount}`,
    `storyplot_scale_${plotPointCount * 2}`,
    `storyplot_scale_${plotPointCount * 3}`
  ]);
});

it("projects many plot points across volumes without rescanning every arc", () => {
  const { book: sourceBook, index } = longWorkspaceScaleFixture(1);
  const volumeCount = 80;
  const plotPointCount = 800;
  index.plot.volumes = Array.from({ length: volumeCount }, (_, i) => ({
    id: `volume_scale_${i + 1}`,
    title: `第 ${i + 1} 卷`,
    order: i + 1,
    summary: ""
  }));
  const arcs = Array.from({ length: plotPointCount }, (_, i) => ({
    id: `arc_volume_scale_${i + 1}`,
    volumeId: `volume_scale_${(i % volumeCount) + 1}`,
    title: `剧情点 ${i + 1}`,
    order: Math.floor(i / volumeCount) + 1,
    summary: "",
    outline: ""
  }));
  index.plot.arcs = arcs;
  index.plot.chapterCards[0]!.volumeId = "volume_scale_1";
  index.plot.chapterCards[0]!.primaryArcId = arcs[0]!.id;
  index.featureSettings.plotItemLayout = "left-tree";
  const book = {
    ...sourceBook,
    navigation: createLongWorkspaceNavigationSnapshot(index)
  };

  let volumeIdReads = 0;
  for (const arc of book.navigation.arcs) {
    const volumeId = arc.volumeId;
    Object.defineProperty(arc, "volumeId", {
      enumerable: true,
      get() {
        volumeIdReads++;
        return volumeId;
      }
    });
  }
  const nodes = flatten(projectLongWorkspaceNavigation(book, index));
  expect(
    nodes.filter((node) => node.longTreeItem?.kind === "plot-point")
  ).toHaveLength(plotPointCount);
  expect(volumeIdReads).toBeLessThan(plotPointCount * 3);
});

it("projects character rows with bounded group, file and continuity reads", () => {
  const characterCount = 800;
  const groupCount = 40;
  const { book: sourceBook, index } = longWorkspaceScaleFixture(2);
  const groupIds = Array.from(
    { length: groupCount },
    (_, i) => `chartype_scale_${i + 1}`
  );
  index.featureSettings.characterAndContinuityItemLayout = "left-tree";
  index.characterTypes = groupIds.map((id, i) => ({
    id,
    title: `类型 ${i + 1}`,
    order: i + 1
  }));
  const characters = Array.from({ length: characterCount }, (_, i) => ({
    id: `character_scale_${i + 1}`,
    name: `人物 ${i + 1}`,
    group: groupIds[i % groupCount]!,
    order: Math.floor(i / groupCount) + 1,
    aliases: []
  }));
  index.characters = characters;
  index.characterFiles = characters.map(({ id }) => ({
    characterId: id,
    coreProfile: {
      id: `file_${id}:core-profile`,
      path: `long/characters/${id}/core-profile.md`,
      updatedAt: index.updatedAt
    },
    relationships: {
      id: `file_${id}:relationships`,
      path: `long/characters/${id}/relationships.md`,
      updatedAt: index.updatedAt
    }
  }));
  const [earlierChapter, laterChapter] = index.chapters;
  earlierChapter!.commitId = "commit_character_earlier";
  laterChapter!.commitId = "commit_character_later";
  const continuityFor = (chapterCardId: string) =>
    characters.map(({ id }) => ({
      characterId: id,
      currentState: {
        id: `file_${id}:current-state:${chapterCardId}`,
        path: `long/chapters/${chapterCardId}/characters/${id}/current-state.md`,
        updatedAt: index.updatedAt
      },
      history: {
        id: `file_${id}:history:${chapterCardId}`,
        path: `long/chapters/${chapterCardId}/characters/${id}/history.md`,
        updatedAt: index.updatedAt
      }
    }));
  const earlierContinuity = continuityFor(earlierChapter!.chapterCardId);
  const laterContinuity = continuityFor(laterChapter!.chapterCardId);
  earlierChapter!.characterContinuity = earlierContinuity;
  laterChapter!.characterContinuity = laterContinuity;
  const commit = (id: string, sequence: number, chapterCardId: string) => ({
    id,
    mode: "structured" as const,
    sequence,
    chapterCardId,
    committedAt: index.updatedAt,
    placementIds: [],
    foreshadowingBeatIds: [],
    recordFile: {
      id: `file_${id}:ledger-record`,
      path: `long/ledger/${id}.json`,
      updatedAt: index.updatedAt
    }
  });
  index.ledger.commits = [
    commit("commit_character_earlier", 2, earlierChapter!.chapterCardId),
    commit("commit_character_later", 1, laterChapter!.chapterCardId)
  ];
  const book = {
    ...sourceBook,
    navigation: createLongWorkspaceNavigationSnapshot(index)
  };

  let indexedGroupReads = 0;
  for (const character of index.characters) {
    const group = character.group;
    Object.defineProperty(character, "group", {
      enumerable: true,
      get() {
        indexedGroupReads++;
        return group;
      }
    });
  }
  let summaryGroupReads = 0;
  for (const character of book.navigation.characters) {
    const group = character.group;
    Object.defineProperty(character, "group", {
      enumerable: true,
      get() {
        summaryGroupReads++;
        return group;
      }
    });
  }
  let characterTypeIdReads = 0;
  for (const type of index.characterTypes) {
    const id = type.id;
    Object.defineProperty(type, "id", {
      enumerable: true,
      get() {
        characterTypeIdReads++;
        return id;
      }
    });
  }
  let characterFileIdReads = 0;
  for (const entry of index.characterFiles) {
    const characterId = entry.characterId;
    Object.defineProperty(entry, "characterId", {
      enumerable: true,
      get() {
        characterFileIdReads++;
        return characterId;
      }
    });
  }
  let continuityReads = 0;
  for (const [chapter, continuity] of [
    [earlierChapter!, earlierContinuity],
    [laterChapter!, laterContinuity]
  ] as const) {
    Object.defineProperty(chapter, "characterContinuity", {
      enumerable: true,
      get() {
        continuityReads++;
        return continuity;
      }
    });
  }

  const nodes = flatten(
    createLongWorkspaceNavigationCache().project(book, index, "zh-CN")
  );
  const characterNodes = nodes.filter(
    (node) => node.longTreeItem?.kind === "character"
  );
  expect(characterNodes).toHaveLength(characterCount);
  expect(summaryGroupReads).toBeLessThan(characterCount * 5);
  expect(indexedGroupReads).toBeLessThan(characterCount * 4);
  expect(characterTypeIdReads).toBeLessThan(characterCount * 2);
  expect(characterFileIdReads).toBeLessThan(characterCount * 4);
  expect(continuityReads).toBeLessThan(10);
  expect(characterNodes.at(-1)!.longWorkspaceSelection!.files[2]!.file.id).toBe(
    `file_character_scale_${characterCount}:current-state:chapter_2`
  );
});

it("projects worldbuilding item rows with one shared category file list", () => {
  const { book: sourceBook, index } = longWorkspaceScaleFixture(1);
  const itemCount = 800;
  index.featureSettings.worldbuildingItemLayout = "left-tree";
  const items = Array.from({ length: itemCount }, (_, i) => ({
    id: `worlditem_scale_${i + 1}`,
    title: `设定 ${i + 1}`,
    order: i + 1,
    file: {
      id: `file_worlditem_scale_${i + 1}:content`,
      path: `long/worldbuilding/world_scale/items/item_${i + 1}.md`,
      updatedAt: index.updatedAt
    }
  }));
  const category = {
    id: "world_scale",
    title: "世界设定",
    order: 1,
    format: "list" as const,
    contentAuthority: "files" as const,
    overview: {
      id: "file_world_scale:overview",
      path: "long/worldbuilding/world_scale/overview.md",
      updatedAt: index.updatedAt
    },
    items
  };
  index.worldbuilding = [category];
  const book = {
    ...sourceBook,
    navigation: createLongWorkspaceNavigationSnapshot(index)
  };
  let fileReads = 0;
  for (const item of items) {
    const file = item.file;
    Object.defineProperty(item, "file", {
      enumerable: true,
      get() {
        fileReads++;
        return file;
      }
    });
  }

  const nodes = flatten(
    createLongWorkspaceNavigationCache().project(book, index, "zh-CN")
  );
  const itemNodes = nodes.filter(
    (node) => node.longTreeItem?.kind === "worldbuilding-item"
  );
  expect(itemNodes).toHaveLength(itemCount);
  expect(fileReads).toBeLessThan(itemCount * 5);
  expect(itemNodes[0]!.longWorkspaceSelection!.files).toBe(
    itemNodes.at(-1)!.longWorkspaceSelection!.files
  );
  expect(itemNodes[0]!.longWorkspaceSelection!.worldbuildingItems).toBe(items);
});

it("keeps volume/order/id precedence and computes the next empty chapter once per projection", () => {
  const { book, index } = longWorkspaceScaleFixture(300);
  index.plot.volumes.push({
    id: "volume_two",
    title: "第二卷",
    order: 0,
    summary: ""
  });
  const first = index.plot.chapterCards[0]!;
  first.volumeId = "volume_two";
  for (const chapter of index.chapters) chapter.bodyStatus = "empty";
  expect(nextWritableLongChapterId(index)).toBe(first.id);
  const lookup = createLongChapterLookup(book, index);
  let reads = 0;
  for (const chapter of index.chapters)
    Object.defineProperty(chapter, "bodyStatus", {
      configurable: true,
      get() {
        reads++;
        return "empty";
      }
    });
  for (const chapter of index.chapters)
    createLongChapterSelection(book, index, chapter.chapterCardId, lookup);
  expect(reads).toBeLessThanOrEqual(600);
  index.chapters.forEach((chapter) =>
    Object.defineProperty(chapter, "bodyStatus", { value: "written" })
  );
  expect(nextWritableLongChapterId(index)).toBeNull();
});

it("reuses content-only directory nodes while selections resolve the latest file versions", () => {
  const { book, index } = longWorkspaceScaleFixture(20);
  const cache = createLongWorkspaceNavigationCache();
  const before = cache.project(book, index, "zh-CN");
  const next = structuredClone(index);
  next.updatedAt = "2026-10-06T00:00:01.000Z";
  next.chapters[0]!.body.updatedAt = next.updatedAt;
  next.plot.volumes[0]!.summary = "后台更新的分卷概要";
  const nextChapter = next.chapters[0]!;
  const characterContinuity = nextChapter.characterContinuity;
  let continuityReads = 0;
  Object.defineProperty(nextChapter, "characterContinuity", {
    configurable: true,
    get() {
      continuityReads++;
      return characterContinuity;
    }
  });
  const nextBook = {
    ...book,
    updatedAt: next.updatedAt,
    navigation: createLongWorkspaceNavigationSnapshot(next)
  };
  const after = cache.project(nextBook, next, "zh-CN");
  expect(after).toBe(before);
  continuityReads = 0;
  const chapter = flatten(after).find(
    (node) => node.longWorkspaceSelection?.key === "chapter:chapter_1"
  )!;
  expect(chapter.longWorkspaceSelection!.files[0]!.file.updatedAt).toBe(
    next.updatedAt
  );
  expect(continuityReads).toBe(0);
  expect(chapter.longWorkspaceSelection!.files[0]!.file).toBe(
    next.chapters[0]!.body
  );
  const expected = JSON.stringify(
    projectLongWorkspaceNavigation(nextBook, next)
  );
  expect(JSON.parse(JSON.stringify(after))).toEqual(JSON.parse(expected));
});

it("does not rescan an unchanged index on repeated projections", () => {
  const { book, index } = longWorkspaceScaleFixture(600);
  const chapters = index.chapters;
  let reads = 0;
  Object.defineProperty(index, "chapters", {
    configurable: true,
    get() {
      reads += 1;
      return chapters;
    }
  });
  const cache = createLongWorkspaceNavigationCache();

  cache.project(book, index, "zh-CN");
  const firstProjectionReads = reads;
  cache.project(book, index, "zh-CN");

  expect(firstProjectionReads).toBeGreaterThan(0);
  expect(reads).toBe(firstProjectionReads);
});

it("rebuilds for order/status/commit/layout/language changes and releases removed books", () => {
  const { book, index } = longWorkspaceScaleFixture(3);
  const cache = createLongWorkspaceNavigationCache();
  let previous = cache.project(book, index, "zh-CN");
  for (const edit of [
    () => {
      index.plot.chapterCards[0]!.narrativeOrder = 3;
      index.plot.chapterCards[2]!.narrativeOrder = 1;
    },
    () => {
      index.chapters[1]!.bodyStatus = "empty";
    },
    () => {
      index.chapters[0]!.commitId = "commit_one";
    },
    () => {
      index.featureSettings.plotItemLayout = "left-tree";
    }
  ]) {
    edit();
    const nextBook = {
      ...book,
      navigation: createLongWorkspaceNavigationSnapshot(index)
    };
    const current = cache.project(nextBook, index, "zh-CN");
    expect(current).not.toBe(previous);
    expect(JSON.stringify(current)).toBe(
      JSON.stringify(projectLongWorkspaceNavigation(nextBook, index))
    );
    previous = current;
  }
  setAppLanguage("en-US", "en-US");
  expect(cache.project(book, index, "en-US")).not.toBe(previous);
  const english = cache.project(book, index, "en-US");
  expect(cache.project(book, index, "en-US", {})).not.toBe(english);
  const retained = cache.project(book, index, "en-US");
  cache.retain(new Set());
  expect(cache.project(book, index, "en-US")).not.toBe(retained);
});
