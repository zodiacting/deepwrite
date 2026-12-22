import { mkdtemp, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LongWorkspaceService } from "../long-workspace-service";

describe("long rewrite source persistence", () => {
  it("binds, preserves same-pack state, resets on replacement and unbinds", async () => {
    const root = await realpath(
      await mkdtemp(join(tmpdir(), "rewrite-source-"))
    );
    const service = new LongWorkspaceService({
      userDataPath: join(root, "user-data"),
      now: () => "2026-12-21T00:00:00.000Z"
    });
    const created = await service.create(root, {
      title: "重写书",
      genre: "其他"
    });
    let opened = await service.bindRewriteSource({
      bookId: created.book.id,
      packId: "pack-a",
      packTitle: "参考A"
    });
    expect(opened.book.workspaceIndex.rewriteSource?.packId).toBe("pack-a");
    await service.updateRewriteBlockState({
      bookId: created.book.id,
      blockId: "b1",
      status: "used",
      note: "保留转折"
    });
    opened = await service.bindRewriteSource({
      bookId: created.book.id,
      packId: "pack-a",
      packTitle: "参考A"
    });
    expect(opened.book.workspaceIndex.rewriteSource?.blockStatuses.b1).toBe(
      "used"
    );
    expect(opened.book.workspaceIndex.rewriteSource?.blockNotes.b1).toBe(
      "保留转折"
    );
    opened = await service.bindRewriteSource({
      bookId: created.book.id,
      packId: "pack-b",
      packTitle: "参考B"
    });
    expect(opened.book.workspaceIndex.rewriteSource?.blockStatuses).toEqual({});
    expect(opened.book.workspaceIndex.rewriteSource?.blockNotes).toEqual({});
    opened = await service.unbindRewriteSource({ bookId: created.book.id });
    expect(opened.book.workspaceIndex.rewriteSource).toBeUndefined();
  });
});
