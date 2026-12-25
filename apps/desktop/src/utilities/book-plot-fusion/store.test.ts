import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  writeFile
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  BookPlotFusionStateSchema,
  createDefaultBookPlotFusionState
} from "@maomaoxiezuo/contracts";
import { PlotFusionSessionStore } from "../../extras/agents/plot-fusion/session-store";
import { FolderCatalogStore } from "../folder-catalog-store";
import { LongBookAnalysisSourceStore } from "../../extras/agents/sources/long-book-source-store";
import { LongWorkspaceService } from "../long-workspace-service";
import { StoryBlockLibraryService } from "../story-block-library/service";
import { BookPlotFusionConflictError, BookPlotFusionStore } from "./store";

const roots = new Set<string>();
const at = "2026-12-22T00:00:00.000Z";

async function fixture() {
  const root = await realpath(
    await mkdtemp(join(tmpdir(), "deepwrite-book-plot-fusion-"))
  );
  roots.add(root);
  const userDataPath = join(root, "user-data");
  const workspaceDirectory = join(root, "workspace");
  await mkdir(join(userDataPath, "config"), { recursive: true });
  await mkdir(workspaceDirectory, { recursive: true });
  const catalog = new FolderCatalogStore({ userDataPath, now: () => at });
  const longWorkspace = new LongWorkspaceService({
    userDataPath,
    now: () => at
  });
  const sessions = new PlotFusionSessionStore(userDataPath);
  const store = new BookPlotFusionStore({
    userDataPath,
    catalog,
    longWorkspace,
    now: () => at
  });
  return {
    root,
    userDataPath,
    workspaceDirectory,
    catalog,
    longWorkspace,
    sessions,
    store
  };
}

afterEach(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true });
  roots.clear();
});

describe("BookPlotFusionStore", () => {
  it("rejects importing the current long work as its own source", async () => {
    const f = await fixture();
    const long = await f.longWorkspace.create(join(f.root, "books"), {
      title: "当前长篇",
      genre: "悬疑"
    });
    const book = { projectType: "long" as const, projectId: long.book.id };
    const sourceBlock = {
      blockId: "self_source",
      sourceRef: {
        kind: "long" as const,
        bookId: long.book.id,
        bookTitle: "当前长篇",
        bookUpdatedAt: at,
        chapterCardIds: ["chapter_1"],
        chapterLabel: "第一章"
      },
      title: "本书事件",
      summary: "不应允许自身成为来源。",
      charCount: 12,
      estimatedTokens: 4
    };
    await expect(
      f.store.updateState({
        book,
        expectedRevision: 0,
        patch: {
          blocks: { self_source: sourceBlock },
          tree: [
            {
              nodeId: "node_self",
              blockId: "self_source",
              parentId: null,
              order: 0,
              relation: "reference",
              enabled: true,
              rawTextOverride: "inherit",
              styleAnchor: false,
              instruction: "",
              targetLinks: []
            }
          ]
        }
      })
    ).rejects.toThrow(/不能把当前正在创作的长篇作为自身融梗来源/u);
  });

  it("preserves the first eight event links, saved outline and author edits when three more events arrive", async () => {
    const f = await fixture();
    const script = await f.catalog.createScriptBook(
      { title: "剧情接续", genre: "悬疑" },
      join(f.root, "books")
    );
    const book = {
      projectId: script.resource.id,
      projectType: "script" as const
    };
    const read = (documentId: string) =>
      f.catalog.readDocument({
        projectId: book.projectId,
        target: "document",
        documentId
      });
    const save = async (documentId: string, content: string) =>
      f.catalog.saveDocument({
        bookId: book.projectId,
        documentId,
        content,
        baseProjectRevision: (await read(documentId)).projectRevision
      });
    const events = Array.from({ length: 11 }, (_, order) => {
      const blockId = `event_${order + 1}`;
      return {
        blockId,
        title: `事件 ${order + 1}`,
        sourceRef: {
          kind: "paste" as const,
          pasteId: blockId,
          title: "旧城",
          chapterLabel: "第一章",
          text: "旧城"
        },
        summary: "雨中来客",
        charCount: 2,
        estimatedTokens: 2
      };
    });
    const patch = (count: number) => ({
      blocks: Object.fromEntries(
        events.slice(0, count).map((b) => [b.blockId, b])
      ),
      tree: events.slice(0, count).map(({ blockId }, order) => ({
        nodeId: `node_${order + 1}`,
        blockId,
        parentId: null,
        order,
        relation: "sequence" as const,
        enabled: true,
        styleAnchor: false,
        instruction: "",
        rawTextOverride: "inherit" as const,
        targetLinks: []
      }))
    });
    const initial = await f.store.updateState({
      book,
      expectedRevision: 0,
      patch: patch(8)
    });
    await save("outline", "第八件事结束时，约好三天后见面。");
    await save("worldbuilding", "每月初一封城。");
    const confirmed = await f.store.updateState({
      book,
      expectedRevision: initial.revision,
      patch: {
        tree: initial.tree.map((n) => ({
          ...n,
          targetLinks: [
            {
              kind: "catalog_stage_doc",
              targetId: "outline",
              relation: "source"
            },
            {
              kind: "catalog_stage_doc",
              targetId: "worldbuilding",
              relation: "source"
            }
          ]
        }))
      }
    });
    const stale = await read("outline");
    await save("outline", "作者改为两天后见面。");
    const more = patch(11);
    const append = {
      book,
      expectedRevision: confirmed.revision,
      patch: { ...more, tree: [...confirmed.tree, ...more.tree.slice(8)] }
    };
    await f.store.updateState(append);
    await expect(f.store.updateState(append)).rejects.toBeInstanceOf(
      BookPlotFusionConflictError
    );
    const reopened = await new BookPlotFusionStore({
      userDataPath: f.userDataPath,
      catalog: f.catalog,
      longWorkspace: f.longWorkspace,
      now: () => at
    }).getState(book);
    expect(reopened.tree).toEqual(append.patch.tree);
    await expect(
      f.catalog.saveDocument({
        bookId: book.projectId,
        documentId: "outline",
        baseProjectRevision: stale.projectRevision,
        content: "过期候选"
      })
    ).rejects.toThrow();
    expect((await read("outline")).content).toBe("作者改为两天后见面。");
    expect((await read("worldbuilding")).content).toBe("每月初一封城。");
  });

  it("atomically initializes and CAS-updates short, script, and long state", async () => {
    const f = await fixture();
    const short = await f.catalog.createShortBook(
      { title: "短篇", genre: "悬疑" },
      join(f.root, "books")
    );
    const script = await f.catalog.createScriptBook(
      { title: "剧本", genre: "悬疑" },
      join(f.root, "books")
    );
    const long = await f.longWorkspace.create(join(f.root, "books"), {
      title: "长篇",
      genre: "悬疑"
    });
    const refs = [
      { projectType: "short" as const, projectId: short.resource.id },
      { projectType: "script" as const, projectId: script.resource.id },
      { projectType: "long" as const, projectId: long.book.id }
    ];

    for (const book of refs) {
      const initial = await f.store.getState(book);
      expect(initial).toMatchObject({
        version: 1,
        revision: 0,
        includeRawText: true,
        cacheRetention: "long",
        blocks: {},
        tree: []
      });
      const updated = await f.store.updateState({
        book,
        expectedRevision: 0,
        patch: { includeRawText: false }
      });
      expect(updated).toMatchObject({ revision: 1, includeRawText: false });
      await expect(
        f.store.updateState({
          book,
          expectedRevision: 0,
          patch: { includeRawText: true }
        })
      ).rejects.toBeInstanceOf(BookPlotFusionConflictError);
      const projectDirectory =
        book.projectType === "long"
          ? (await f.longWorkspace.catalog.open(book.projectId))
              .projectDirectory
          : await f.catalog.managedProjectDirectory(book.projectId);
      expect(
        BookPlotFusionStateSchema.parse(
          JSON.parse(
            await readFile(join(projectDirectory, "plot-fusion.json"), "utf8")
          )
        ).revision
      ).toBe(1);
    }
  });

  it("migrates the exact registered rewrite pack, preserving notes and skipped state", async () => {
    const f = await fixture();
    await writeFile(
      join(f.userDataPath, "config", "workspace-directory.json"),
      JSON.stringify({ version: 1, path: f.workspaceDirectory })
    );
    const sourceStore = new LongBookAnalysisSourceStore(f.workspaceDirectory);
    await sourceStore.save({
      id: "source-a",
      kind: "txt",
      name: "测试来源",
      chapters: ["甲乙丙丁", "戊己庚辛", "壬癸子丑"].map((text, index) => ({
        id: `chapter-${index + 1}`,
        order: index + 1,
        title: `第${index + 1}章`,
        sourceName: "fixture",
        text,
        charCount: text.length
      })),
      diagnostics: []
    });
    const storyBlocks = new StoryBlockLibraryService({
      workspaceDirectory: f.workspaceDirectory,
      longs: f.longWorkspace,
      analysisSources: sourceStore
    });
    const pack = await storyBlocks.createPackFromSource({
      operation: "createPackFromSource",
      source: { kind: "analysis_source", sourceId: "source-a" }
    });
    const withBlock = await storyBlocks.createManualBlock({
      operation: "createManualBlock",
      packId: pack.packId,
      expectedRevision: pack.revision,
      title: "关键事件",
      summary: "守夜人发现线索。",
      selection: {
        mode: "segment",
        chapterId: "chapter-1",
        startCodePoint: 0,
        endCodePoint: 4
      }
    });
    const long = await f.longWorkspace.create(join(f.root, "books"), {
      title: "旧改写书",
      genre: "悬疑"
    });
    const block = withBlock.blocks[0]!;
    await f.longWorkspace.bindRewriteSource({
      bookId: long.book.id,
      packId: withBlock.packId,
      packTitle: withBlock.title
    });
    await f.longWorkspace.updateRewriteBlockState({
      bookId: long.book.id,
      blockId: block.blockId,
      status: "skipped",
      note: "保留原有改写备注。"
    });

    const state = await f.store.getState({
      projectType: "long",
      projectId: long.book.id
    });
    expect(state.migratedFromRewriteSourceAt).toBe(at);
    expect(state.tree).toHaveLength(1);
    expect(state.tree[0]).toMatchObject({
      enabled: false,
      instruction: "保留原有改写备注。",
      relation: "reference"
    });
    expect(state.blocks[state.tree[0]!.blockId]).toMatchObject({
      title: "关键事件",
      summary: "守夜人发现线索。"
    });
    const openedLong = await f.longWorkspace.catalog.open(long.book.id);
    expect(
      JSON.parse(
        await readFile(
          join(openedLong.projectDirectory, "plot-fusion.json"),
          "utf8"
        )
      )
    ).toEqual(state);
  });

  it("refuses a mismatched rewrite pack without creating fusion state", async () => {
    const f = await fixture();
    await writeFile(
      join(f.userDataPath, "config", "workspace-directory.json"),
      JSON.stringify({ version: 1, path: f.workspaceDirectory })
    );
    const long = await f.longWorkspace.create(join(f.root, "books"), {
      title: "来源变化",
      genre: "悬疑"
    });
    await f.longWorkspace.bindRewriteSource({
      bookId: long.book.id,
      packId: "missing-pack",
      packTitle: "原剧情块集"
    });
    await expect(
      f.store.getState({ projectType: "long", projectId: long.book.id })
    ).rejects.toThrow(/剧情块包不存在/u);
    const openedLong = await f.longWorkspace.catalog.open(long.book.id);
    await expect(
      readFile(join(openedLong.projectDirectory, "plot-fusion.json"), "utf8")
    ).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("moves a legacy session into a new book and keeps an explicit source receipt", async () => {
    const f = await fixture();
    const session = await f.sessions.createSession({
      title: "旧融梗会话",
      includeRawText: true,
      cacheRetention: "short",
      blocks: {},
      tree: [],
      drafts: [
        {
          draftId: "draft_legacy_1",
          parentDraftId: null,
          version: 1,
          title: "历史采纳稿",
          content: "已经采纳的旧稿全文。",
          createdAt: at,
          sourceTurnId: "turn_legacy_1",
          treeVersion: 0
        }
      ],
      activeDraftId: "draft_legacy_1"
    });
    const migrated = await f.store.migrateLegacySession({
      sessionId: session.sessionId,
      projectType: "short",
      title: "迁移作品",
      genre: "悬疑",
      legacySession: session
    });
    expect(migrated.book.projectType).toBe("short");
    expect(migrated.state).toMatchObject({
      revision: 1,
      cacheRetention: "short",
      includeRawText: true,
      legacySourceSessionId: session.sessionId,
      activeLegacyDraftId: "draft_legacy_1",
      legacyDrafts: [
        expect.objectContaining({
          draftId: "draft_legacy_1",
          content: "已经采纳的旧稿全文。"
        })
      ]
    });
    expect((await f.sessions.getSession(session.sessionId)).sessionId).toBe(
      session.sessionId
    );
    expect(
      (await f.sessions.listSessions()).map(({ sessionId }) => sessionId)
    ).toContain(session.sessionId);
  });

  it("links and prunes exact target kinds without touching similarly named IDs", async () => {
    const f = await fixture();
    const created = await f.catalog.createShortBook(
      { title: "关联测试", genre: "悬疑" },
      join(f.root, "books")
    );
    const book = {
      projectType: "short" as const,
      projectId: created.resource.id
    };
    const initial = await f.store.getState(book);
    const block = {
      blockId: "source-block",
      sourceRef: {
        kind: "paste" as const,
        pasteId: "paste-a",
        title: "原文",
        chapterLabel: "场景选段",
        text: "守夜人发现旧信。"
      },
      title: "关键事件",
      summary: "守夜人发现旧信。",
      charCount: 9,
      estimatedTokens: 3
    };
    const linked = await f.store.updateState({
      book,
      expectedRevision: initial.revision,
      patch: {
        blocks: { [block.blockId]: block },
        tree: [
          {
            nodeId: "node-a",
            blockId: block.blockId,
            parentId: null,
            order: 0,
            relation: "reference",
            enabled: true,
            rawTextOverride: "inherit",
            styleAnchor: false,
            instruction: "",
            targetLinks: [
              { kind: "catalog_plot_card", targetId: "same-id" },
              { kind: "catalog_character", targetId: "same-id" }
            ]
          }
        ]
      }
    });
    const pruned = await f.store.pruneTargetLinks(
      book,
      "catalog_plot_card",
      "same-id"
    );
    expect(pruned.revision).toBe(linked.revision + 1);
    expect(pruned.tree[0]?.targetLinks).toEqual([
      { kind: "catalog_character", targetId: "same-id" }
    ]);
  });

  it("commits long chapter deletion and fusion-link cleanup in one project transaction", async () => {
    const f = await fixture();
    const created = await f.longWorkspace.create(join(f.root, "books"), {
      title: "长篇关联删除",
      genre: "悬疑"
    });
    const opened = await f.longWorkspace.catalog.open(created.book.id);
    const chapterId = opened.book.workspaceIndex.plot.chapterCards[0]!.id;
    const state = BookPlotFusionStateSchema.parse({
      ...createDefaultBookPlotFusionState(at),
      blocks: {
        block_long: {
          blockId: "block_long",
          sourceRef: {
            kind: "paste",
            pasteId: "paste_long",
            title: "章节参考",
            chapterLabel: "第一章",
            text: "守夜人发现旧信。"
          },
          title: "章节线索",
          summary: "守夜人发现旧信。",
          charCount: 9,
          estimatedTokens: 3
        }
      },
      tree: [
        {
          nodeId: "node_long",
          blockId: "block_long",
          parentId: null,
          order: 0,
          relation: "reference",
          enabled: true,
          rawTextOverride: "inherit",
          styleAnchor: false,
          instruction: "",
          targetLinks: [
            { kind: "long_chapter_card", targetId: chapterId },
            { kind: "long_arc", targetId: chapterId }
          ]
        }
      ]
    });
    await writeFile(
      join(opened.projectDirectory, "plot-fusion.json"),
      JSON.stringify(state),
      "utf8"
    );

    const deletionBatch = {
      updatedAt: at,
      operations: [{ type: "chapter.delete" as const, id: chapterId }],
      documentWrites: []
    };
    const preview = await f.longWorkspace.previewOperations({
      bookId: created.book.id,
      batch: deletionBatch
    });
    await f.longWorkspace.applyOperations(
      {
        bookId: created.book.id,
        batch: {
          ...deletionBatch,
          expectedImpact: preview.preview.confirmation
        }
      },
      async (projectDirectory) =>
        await f.store.planTargetLinkPrunes(projectDirectory, [
          { kind: "long_chapter_card", targetId: chapterId }
        ])
    );

    const savedFusion = BookPlotFusionStateSchema.parse(
      JSON.parse(
        await readFile(
          join(opened.projectDirectory, "plot-fusion.json"),
          "utf8"
        )
      )
    );
    expect(savedFusion.revision).toBe(1);
    expect(savedFusion.tree[0]?.targetLinks).toEqual([
      { kind: "long_arc", targetId: chapterId }
    ]);
    const savedBook = await f.longWorkspace.catalog.open(created.book.id);
    expect(
      savedBook.book.workspaceIndex.plot.chapterCards.some(
        ({ id }) => id === chapterId
      )
    ).toBe(false);
  });
});
