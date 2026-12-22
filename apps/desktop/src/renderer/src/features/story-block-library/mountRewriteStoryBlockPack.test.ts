import type {
  LongOpenBookResult,
  LongPreloadApi
} from "@maomaoxiezuo/contracts/renderer";
import { expect, it, vi } from "vitest";
import { mountRewriteStoryBlockPack } from "./mountRewriteStoryBlockPack";

it("rolls back exactly the new book when binding fails and leaves an existing book alone", async () => {
  const error = new Error("无法挂载");
  const api = {
    create: vi
      .fn<LongPreloadApi["create"]>()
      .mockResolvedValue({ book: { id: "new-book" } } as LongOpenBookResult),
    delete: vi
      .fn<LongPreloadApi["delete"]>()
      .mockResolvedValue({ bookId: "new-book", removed: true }),
    bindRewriteSource: vi
      .fn<LongPreloadApi["bindRewriteSource"]>()
      .mockRejectedValue(error)
  };
  const pack = { packId: "pack", title: "测试剧情" };
  await expect(
    mountRewriteStoryBlockPack(api, pack, {
      mode: "new",
      bookId: "existing-book"
    })
  ).rejects.toBe(error);
  expect(api.bindRewriteSource).toHaveBeenLastCalledWith({
    bookId: "new-book",
    packId: "pack"
  });
  expect(api.delete).toHaveBeenCalledExactlyOnceWith({ bookId: "new-book" });
  await expect(
    mountRewriteStoryBlockPack(api, pack, {
      mode: "existing",
      bookId: "existing-book"
    })
  ).rejects.toBe(error);
  expect(api.bindRewriteSource).toHaveBeenLastCalledWith({
    bookId: "existing-book",
    packId: "pack"
  });
  expect(api.delete).toHaveBeenCalledTimes(1);
});
