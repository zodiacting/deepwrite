import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  findBookDir,
  listLibrary,
  manifestPath,
  readManifest,
  removeBookDirectory
} from "./storage";

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true }))
  );
});

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "fanqie-storage-"));
  tempDirs.push(dir);
  return dir;
}

describe("fanqie storage", () => {
  it("ignores corrupt manifests instead of crashing the library", async () => {
    const root = await tempDir();
    const dir = path.join(root, "坏书_123456");
    await mkdir(dir, { recursive: true });
    await writeFile(
      manifestPath(dir),
      '{"bookId":"7000000000000000000"}',
      "utf8"
    );

    await expect(readManifest(dir)).resolves.toBeNull();
    await expect(listLibrary(root)).resolves.toEqual([]);
    await expect(findBookDir(root, "7000000000000000000")).resolves.toBeNull();
  });

  it("normalizes a valid manifest and tolerates missing fields", async () => {
    const root = await tempDir();
    const dir = path.join(root, "测试书_123456");
    await mkdir(dir, { recursive: true });
    await writeFile(
      manifestPath(dir),
      JSON.stringify({
        bookId: "7000000000000000000",
        title: "测试书",
        bookChapterCount: 12,
        updatedAt: "2026-01-01T00:00:00.000Z",
        chapters: [
          {
            itemId: "7000000000000000001",
            title: "第1章",
            order: 1,
            file: "0001-第1章.md",
            words: 100
          }
        ]
      }),
      "utf8"
    );

    const manifest = await readManifest(dir);
    expect(manifest).toMatchObject({
      bookId: "7000000000000000000",
      title: "测试书",
      author: "",
      bookChapterCount: 12
    });
    expect(manifest?.chapters).toHaveLength(1);
    const shelf = await listLibrary(root);
    expect(shelf[0]).toMatchObject({ downloadedCount: 1, chapterCount: 12 });
  });

  it("refuses to delete anything outside the research root", async () => {
    const root = await tempDir();
    const outside = await tempDir();
    await expect(removeBookDirectory(root, outside)).rejects.toThrow(
      /资料库目录之外/u
    );
    await expect(removeBookDirectory(root, root)).rejects.toThrow(
      /资料库目录之外/u
    );
  });
});
