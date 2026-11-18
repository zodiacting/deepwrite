import { createHash } from "node:crypto";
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
  longCharacterCoreProfileFileId,
  longCharacterRelationshipsFileId
} from "@maomaoxiezuo/contracts";
import { FolderCatalogStore } from "./folder-catalog-store";
import { LongWorkspaceService } from "./long-workspace-service";
import { prepareScriptAdaptationWorkspace } from "./script-adaptation-preparation";

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))
  );
});
const cardId =
  "adaptation_character_" +
  createHash("sha256").update("character_father").digest("hex").slice(0, 24);
async function fixture() {
  const root = await realpath(
    await mkdtemp(join(tmpdir(), "maomao-adaptation-prepare-"))
  );
  roots.push(root);
  const userDataPath = join(root, "profile");
  const longs = new LongWorkspaceService({ userDataPath });
  const source = await longs.create(root, { title: "父女来信", genre: "悬疑" });
  const index = source.book.workspaceIndex;
  const now = new Date().toISOString();
  const profile = {
    id: longCharacterCoreProfileFileId("character_father"),
    path: "long/characters/father/core-profile.md",
    updatedAt: now
  };
  const relationships = {
    id: longCharacterRelationshipsFileId("character_father"),
    path: "long/characters/father/relationships.md",
    updatedAt: now
  };
  await longs.applyOperations({
    bookId: source.book.id,
    batch: {
      updatedAt: now,
      documentWrites: [],
      operations: [
        {
          type: "character.create",
          character: {
            id: "character_father",
            name: "父亲",
            group: "protagonist",
            order: 1,
            aliases: ["老周"]
          },
          files: {
            characterId: "character_father",
            coreProfile: profile,
            relationships
          }
        },
        {
          type: "arc.create",
          arc: {
            id: "arc_letter",
            volumeId: index.plot.volumes[0]!.id,
            title: "门外来信",
            order: 99,
            outline: "先听见女儿，再看见来信。"
          }
        },
        {
          type: "foreshadowing.create",
          thread: {
            id: "foreshadow_letter",
            title: "信封署名",
            coreQuestion: "谁寄来的信？",
            truthEventId: null,
            expectedReaderEffect: "担心父亲",
            status: "planned",
            beats: []
          }
        }
      ]
    }
  });
  const profileText = "父亲：我会等你回家。😀\n".repeat(1700);
  await longs.writeDocument({
    bookId: source.book.id,
    fileId: profile.id,
    content: profileText
  });
  await longs.writeDocument({
    bookId: source.book.id,
    fileId: relationships.id,
    content: "女儿一直相信父亲。"
  });
  const chapter = index.chapters[0]!;
  await longs.writeDocument({
    bookId: source.book.id,
    fileId: chapter.card.id,
    content: "第1章章卡：父女重逢。"
  });
  await longs.writeDocument({
    bookId: source.book.id,
    fileId: chapter.body.id,
    content: "原著正文：女儿回家。"
  });
  const catalog = new FolderCatalogStore({ userDataPath });
  const script = await catalog.createScriptBook(
    {
      title: "父女来信剧本",
      genre: "其他",
      adaptation: {
        source: { bookId: source.book.id, title: "父女来信" },
        planningNotes: "已确认规划：第1集门外来客。"
      }
    },
    root
  );
  const prepare = () =>
    prepareScriptAdaptationWorkspace(catalog, longs, script.resource.id);
  const read = (documentId: string) =>
    catalog.readDocument({
      projectId: script.resource.id,
      target: "document",
      documentId
    });
  return {
    root,
    userDataPath,
    longs,
    source,
    catalog,
    script,
    prepare,
    read,
    chapter,
    profileText
  };
}

describe("native screenplay adaptation preparation", () => {
  it("persists full source cards, plot, foreshadowing and chapter cards in native screenplay locations without copying prose", async () => {
    const f = await fixture();
    await f.prepare();
    const book = (await f.catalog.snapshot()).books.find(
      (book) => book.id === f.script.resource.id
    )!;
    expect(book.characterStructure).toMatchObject({
      format: "list",
      items: [{ id: cardId, title: "父亲" }]
    });
    expect((await f.read(cardId)).content).toContain(f.profileText);
    expect((await f.read(cardId)).content).toContain("女儿一直相信父亲。");
    const records = (await f.read("adaptation_sources")).content;
    for (const expected of [
      "门外来信",
      "信封署名",
      "第1章章卡：父女重逢。",
      "foreshadow_letter",
      "尚待改编确认"
    ])
      expect(records).toContain(expected);
    expect(records).not.toContain("原著正文：女儿回家。");
    expect((await f.read("outline")).content).toBe(
      "已确认规划：第1集门外来客。"
    );
    expect(book.draft.sections[0]!.body.content).toBe("");
    expect(
      book.plotStages
        .filter((stage) => stage.id.startsWith("adaptation_"))
        .every((stage) => stage.enabled)
    ).toBe(true);
    expect(
      (
        await f.longs.readDocument({
          bookId: f.source.book.id,
          fileId: f.chapter.body.id,
          offset: 0,
          maxCharacters: 100
        })
      ).content
    ).toBe("原著正文：女儿回家。");
  });
  it("prepares an old script once under retries/concurrency/restart and preserves manual edits and episodes", async () => {
    const f = await fixture();
    await f.catalog.saveDocument({
      bookId: f.script.resource.id,
      documentId: "character_design",
      content: "作者已确认的人物方向。"
    });
    await f.catalog.saveDocument({
      bookId: f.script.resource.id,
      documentId: f.script.resource.draft.sections[0]!.body.id,
      content: "第一集已手改正文。"
    });
    await Promise.all([f.prepare(), f.prepare()]);
    await f.catalog.saveDocument({
      bookId: f.script.resource.id,
      documentId: cardId,
      content: "作者手改：保留父亲沉默。"
    });
    const before = await f.catalog.snapshot();
    const restarted = new FolderCatalogStore({ userDataPath: f.userDataPath });
    await prepareScriptAdaptationWorkspace(
      restarted,
      {
        getWorkspaceIndex: async () => {
          throw new Error("原书暂不在线");
        },
        readDocument: f.longs.readDocument.bind(f.longs)
      },
      f.script.resource.id
    );
    expect(await restarted.snapshot()).toEqual(before);
    expect((await f.read("character_design")).content).toBe(
      "作者已确认的人物方向。"
    );
    expect((await f.read(cardId)).content).toBe("作者手改：保留父亲沉默。");
    expect(
      (await f.read(f.script.resource.draft.sections[0]!.body.id)).content
    ).toBe("第一集已手改正文。");
  });
  it("keeps adaptation stages local and prepares another screenplay after catalog refresh", async () => {
    const f = await fixture();
    await f.prepare();
    const snapshot = await f.catalog.snapshot();
    expect(
      snapshot.creativePlotStages.some((stage) =>
        stage.id.startsWith("adaptation_")
      )
    ).toBe(false);
    const next = await f.catalog.createScriptBook(
      {
        title: "另一部关联剧本",
        genre: "其他",
        adaptation: {
          source: f.script.resource.adaptationSource!,
          planningNotes: "保留这部剧本独立的规划。"
        }
      },
      f.root
    );
    await prepareScriptAdaptationWorkspace(
      f.catalog,
      f.longs,
      next.resource.id
    );
    const unrelated = await f.catalog.createShortBook(
      { title: "另一部短篇", genre: "其他" },
      f.root
    );
    const refreshed = await f.catalog.snapshot();
    for (const id of [f.script.resource.id, next.resource.id]) {
      const book = refreshed.books.find((entry) => entry.id === id)!;
      expect(
        book.plotStages.filter((stage) => stage.id.startsWith("adaptation_"))
      ).toHaveLength(2);
    }
    expect(
      refreshed.books
        .find((entry) => entry.id === unrelated.resource.id)!
        .plotStages.some((stage) => stage.id.startsWith("adaptation_"))
    ).toBe(false);
  });
  it("keeps an existing same-name character and stores the complete original in the source document", async () => {
    const f = await fixture();
    const listed = await f.catalog.mutateCharacterStructure({
      bookId: f.script.resource.id,
      baseProjectRevision: f.script.resource.projectRevision!,
      mutation: { type: "setFormat", format: "list" }
    });
    await f.catalog.mutateCharacterStructure({
      bookId: f.script.resource.id,
      baseProjectRevision: listed.projectRevision!,
      mutation: { type: "createItem", title: "父亲", itemId: "manual-father" }
    });
    await f.catalog.saveDocument({
      bookId: f.script.resource.id,
      documentId: "manual-father",
      content: "作者已改父亲身份。"
    });
    await f.prepare();
    const book = (await f.catalog.snapshot()).books.find(
      (book) => book.id === f.script.resource.id
    )!;
    if (book.characterStructure.format !== "list")
      throw new Error("missing list");
    expect(
      book.characterStructure.items.filter((item) => item.title === "父亲")
    ).toHaveLength(1);
    expect((await f.read(book.characterStructure.items[0]!.id)).content).toBe(
      "作者已改父亲身份。"
    );
    expect((await f.read("adaptation_sources")).content).toContain(
      f.profileText
    );
  });
  it("does not let metadata updates forge or erase the Core preparation receipt", async () => {
    const f = await fixture();
    const source = f.script.resource.adaptationSource!;
    const forged = await f.catalog.updateBook({
      bookId: f.script.resource.id,
      adaptationSource: {
        ...source,
        preparedAt: "2000-01-01T00:00:00.000Z",
        preparedSourceUpdatedAt: "2000-01-01T00:00:00.000Z"
      }
    });
    expect(
      forged.bookType === "script" && forged.adaptationSource?.preparedAt
    ).toBeUndefined();
    await f.prepare();
    const prepared = (await f.catalog.indexSnapshot()).books.find(
      (book) => book.id === f.script.resource.id
    )!;
    if (prepared.bookType !== "script") throw new Error("missing screenplay");
    expect(prepared.adaptationSource?.preparedAt).toBeTruthy();
    const refreshed = await f.catalog.updateBook({
      bookId: prepared.id,
      adaptationSource: { ...source, sessionId: "new-planning-session" }
    });
    expect(
      refreshed.bookType === "script" && refreshed.adaptationSource
    ).toMatchObject({
      preparedAt: prepared.adaptationSource!.preparedAt,
      preparedSourceUpdatedAt:
        prepared.adaptationSource!.preparedSourceUpdatedAt,
      sessionId: "new-planning-session"
    });
  });
  it("rolls back source handoff when an unregistered file already occupies a destination", async () => {
    const f = await fixture();
    const directory = join(f.script.projectDirectory, "adaptation");
    await mkdir(directory);
    const occupied = join(directory, "adaptation_progress.md");
    await writeFile(occupied, "外部编辑器已有记录。", "utf8");
    const before = await f.catalog.snapshot();
    await expect(f.prepare()).rejects.toThrow();
    expect(await readFile(occupied, "utf8")).toBe("外部编辑器已有记录。");
    expect(await f.catalog.snapshot()).toEqual(before);
    await expect(readFile(join(directory, cardId + ".md"))).rejects.toThrow();
    await rm(occupied);
    await f.prepare();
    expect((await f.read(cardId)).content).toContain(f.profileText);
  });
  it("rejects oversized handoff before committing any files", async () => {
    const f = await fixture();
    const before = await f.catalog.snapshot();
    const bounded = new FolderCatalogStore({
      userDataPath: f.userDataPath,
      maxMarkdownBytes: 1024
    });
    await expect(
      prepareScriptAdaptationWorkspace(bounded, f.longs, f.script.resource.id)
    ).rejects.toThrow("byte limit");
    expect(await f.catalog.snapshot()).toEqual(before);
    await expect(
      readFile(join(f.script.projectDirectory, "adaptation", cardId + ".md"))
    ).rejects.toThrow();
  });
  it("rejects unavailable/changing source before any screenplay write", async () => {
    const f = await fixture();
    const before = await f.catalog.snapshot();
    await expect(
      prepareScriptAdaptationWorkspace(
        f.catalog,
        {
          getWorkspaceIndex: async () => {
            throw new Error("missing source");
          },
          readDocument: f.longs.readDocument.bind(f.longs)
        },
        f.script.resource.id
      )
    ).rejects.toThrow("missing source");
    let queries = 0;
    await expect(
      prepareScriptAdaptationWorkspace(
        f.catalog,
        {
          getWorkspaceIndex: async (input) => {
            const result = await f.longs.getWorkspaceIndex(input);
            if (++queries === 2)
              result.workspaceIndex.updatedAt = "2099-01-01T00:00:00.000Z";
            return result;
          },
          readDocument: f.longs.readDocument.bind(f.longs)
        },
        f.script.resource.id
      )
    ).rejects.toThrow("原著资料有更新");
    expect(await f.catalog.snapshot()).toEqual(before);
  });
});
