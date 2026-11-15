import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { decompositionFixture } from "./test-support";
import { runDecompositionFaux } from "./faux-run.test-support";
import { cleanupDecompositionRoots } from "./fixture-cleanup.test-support";
import { openDecompositionWritingSource } from "./writing-source";
import { DecompositionService } from "./service";
import { LongWorkspaceService } from "../long-workspace-service";
import { FolderCatalogStore } from "../folder-catalog-store";

const roots: string[] = [];
afterEach(() => cleanupDecompositionRoots(roots));
async function fixture(mode: "materials" | "continuation" = "materials") {
  const f = await decompositionFixture(
    mode,
    3,
    (order) => `女儿：爸，我回来了。\n第${order}章原文。铜铃与伏笔1。`
  );
  roots.push(f.root);
  const job = await runDecompositionFaux(f);
  return { ...f, job };
}

describe("saved decomposition to writing conversation", () => {
  it.each(["continuation", "materials"] as const)(
    "%s 旧任务切换改编用途不重拆，重启与重复接续读取最新用途",
    async (mode) => {
      const f = await fixture(mode);
      const opened = await openDecompositionWritingSource(f.service, f.job.id);
      const before = await f.service.state.load(f.job.id);
      const write = vi.spyOn(f.service, "advance");
      const changed = await f.service.control({
        jobId: f.job.id,
        action: "set-writing-intent",
        writingIntent: "screenplay_adaptation"
      });
      expect(changed).toMatchObject({
        writingIntent: "screenplay_adaptation",
        mode,
        phase: "done",
        status: "completed"
      });
      expect(changed?.units).toEqual(before.units);
      expect(changed?.source).toEqual(before.source);
      expect(changed?.target).toEqual(before.target);
      expect(changed?.outputVersion).toBe(before.outputVersion);
      expect(write).not.toHaveBeenCalled();
      const restarted = new DecompositionService(
        f.root,
        new LongWorkspaceService({ userDataPath: f.userDataPath }),
        new FolderCatalogStore({ userDataPath: f.userDataPath })
      );
      expect(await openDecompositionWritingSource(restarted, f.job.id)).toEqual(
        { ...opened, writingIntent: "screenplay_adaptation" }
      );
      expect((await restarted.longs.list()).books).toHaveLength(1);
      await restarted.control({
        jobId: f.job.id,
        action: "set-writing-intent",
        writingIntent: "continuation"
      });
      expect(await openDecompositionWritingSource(restarted, f.job.id)).toEqual(
        { ...opened, writingIntent: "continuation" }
      );
    },
    60_000
  );

  it("未完成任务不能通过用途更新推进、停止或重置拆书", async () => {
    const f = await decompositionFixture("continuation");
    roots.push(f.root);
    const before = await f.service.state.load(f.job.id);
    await expect(
      f.service.control({
        jobId: f.job.id,
        action: "set-writing-intent",
        writingIntent: "screenplay_adaptation"
      })
    ).rejects.toThrow("请先完成拆书");
    expect(await f.service.state.load(f.job.id)).toEqual(before);
  });
  it("preserves the full original and native analysis, binds the material libraries, and reopens without duplicates after restart", async () => {
    const f = await fixture();
    const before = await readFile(
      join(f.service.state.directory(f.job.id), "job.json"),
      "utf8"
    );
    const library = (await f.catalog.snapshot()).materials.find(
      (library) => library.entries.length
    )!;
    await f.catalog.saveLibraryEntry({
      domain: "material",
      libraryId: library.id,
      entryId: library.entries[0]!.id,
      content: "作者在拆书后修改的素材内容"
    });
    const materialSnapshot = await f.catalog.snapshot();
    const { bookId } = await openDecompositionWritingSource(
      f.service,
      f.job.id
    );
    const opened = await f.longs.open({ bookId });
    const root = (await f.longs.catalog.open(bookId)).projectDirectory;
    expect(opened.book.workspaceIndex.chapters).toHaveLength(3);
    for (const [i, chapter] of opened.book.workspaceIndex.chapters.entries()) {
      expect(await readFile(join(root, chapter.body.path), "utf8")).toBe(
        f.source.chapters[i]!.text
      );
      expect(await readFile(join(root, chapter.card.path), "utf8")).toContain(
        "**关键事件**"
      );
    }
    expect(opened.book.workspaceIndex.characters.length).toBeGreaterThan(0);
    expect(opened.book.workspaceIndex.worldbuilding.length).toBeGreaterThan(0);
    expect(opened.book.workspaceIndex.ledger.commits).toHaveLength(0);
    if (f.job.target?.kind !== "material-group")
      throw new Error("fixture target");
    for (const [kind, id] of Object.entries(f.job.target.libraryIds))
      expect(opened.book.linkedMaterialIdsByKind[kind as "plot"]).toContain(id);
    expect((await f.catalog.snapshot()).materials).toEqual(
      materialSnapshot.materials
    );
    expect(
      await readFile(
        join(f.service.state.directory(f.job.id), "job.json"),
        "utf8"
      )
    ).toBe(before);
    const restarted = new DecompositionService(
      f.root,
      new LongWorkspaceService({ userDataPath: f.userDataPath }),
      new FolderCatalogStore({ userDataPath: f.userDataPath })
    );
    expect(await openDecompositionWritingSource(restarted, f.job.id)).toEqual({
      bookId
    });
    expect((await restarted.longs.list()).books).toHaveLength(1);
    expect(await restarted.state.list()).toHaveLength(1);
  }, 60_000);

  it("recovers after a native result is committed but its journal save is interrupted, keeping later user edits", async () => {
    const f = await fixture();
    const transact = f.longs.store.transactManaged.bind(f.longs.store);
    let reads = 0;
    const spy = vi
      .spyOn(f.longs.store, "transactManaged")
      .mockImplementation(async (...args) => {
        const result = await transact(...args);
        if (++reads === 4) throw new Error("simulated interruption");
        return result;
      });
    await expect(
      openDecompositionWritingSource(f.service, f.job.id)
    ).rejects.toThrow("simulated interruption");
    spy.mockRestore();
    const { bookId } = await openDecompositionWritingSource(
      f.service,
      f.job.id
    );
    const chapter = (await f.longs.open({ bookId })).book.workspaceIndex
      .chapters[0]!;
    await f.longs.writeDocument({
      bookId,
      fileId: chapter.card.id,
      content: "作者之后完善的章节梗概"
    });
    await expect(
      openDecompositionWritingSource(f.service, f.job.id)
    ).resolves.toEqual({ bookId });
    expect(
      (
        await f.longs.readDocument({
          bookId,
          fileId: chapter.card.id,
          offset: 0,
          maxCharacters: 10000
        })
      ).content
    ).toBe("作者之后完善的章节梗概");
    expect(
      (await f.longs.open({ bookId })).book.workspaceIndex.ledger.commits
    ).toHaveLength(0);
  }, 60_000);

  it("rejects missing source/results before creating a destination and coalesces repeated requests", async () => {
    const f = await fixture();
    const read = vi
      .spyOn(f.service, "source")
      .mockRejectedValueOnce(new Error("source missing"));
    await expect(
      openDecompositionWritingSource(f.service, f.job.id)
    ).rejects.toThrow("source missing");
    expect((await f.longs.list()).books).toHaveLength(0);
    read.mockRestore();
    const record = vi
      .spyOn(f.service.reader, "record")
      .mockRejectedValueOnce(new Error("saved result missing"));
    await expect(
      openDecompositionWritingSource(f.service, f.job.id)
    ).rejects.toThrow("saved result missing");
    expect((await f.longs.list()).books).toHaveLength(0);
    record.mockRestore();
    const requests = await Promise.all([
      openDecompositionWritingSource(f.service, f.job.id),
      openDecompositionWritingSource(f.service, f.job.id)
    ]);
    expect(requests[0]).toEqual(requests[1]);
    expect((await f.longs.list()).books).toHaveLength(1);
  }, 60_000);

  it("opens continuation-mode originals directly", async () => {
    const f = await fixture("continuation");
    if (f.job.target?.kind !== "long") throw new Error("fixture target");
    expect(await openDecompositionWritingSource(f.service, f.job.id)).toEqual({
      bookId: f.job.target.bookId
    });
    expect((await f.longs.list()).books).toHaveLength(1);
  }, 60_000);
});
