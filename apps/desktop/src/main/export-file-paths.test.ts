import {
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  writeFile
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { writeExportFileAtomically } from "./export-file-paths";

vi.mock("node:fs/promises", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...fs,
    writeFile: vi.fn(fs.writeFile),
    rename: vi.fn(fs.rename),
    rm: vi.fn(fs.rm)
  };
});

beforeEach(() => vi.resetAllMocks());

describe("atomic export files", () => {
  it("uses unique exclusive temporary files for concurrent exports and preserves existing .part files", async () => {
    const directory = await mkdtemp(join(tmpdir(), "maomao-atomic-export-"));
    const path = join(directory, "毛毛写作.txt");
    try {
      await writeFile(`${path}.part`, "existing");
      vi.mocked(writeFile).mockClear();
      await Promise.all([
        writeExportFileAtomically(path, Buffer.from("first")),
        writeExportFileAtomically(path, Buffer.from("second"))
      ]);
      const calls = vi.mocked(writeFile).mock.calls;
      expect(calls).toHaveLength(2);
      expect(new Set(calls.map(([temp]) => temp)).size).toBe(2);
      for (const [temp, , options] of calls) {
        expect(temp).toMatch(
          new RegExp(`\\.${process.pid}\\.[a-f0-9]{12}\\.part$`, "u")
        );
        expect(options).toEqual({ flag: "wx" });
      }
      expect(await readFile(`${path}.part`, "utf8")).toBe("existing");
      expect(["first", "second"]).toContain(await readFile(path, "utf8"));
      expect((await readdir(directory)).sort()).toEqual([
        "毛毛写作.txt",
        "毛毛写作.txt.part"
      ]);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it.each(["write", "rename"] as const)(
    "preserves the original %s error when cleanup fails",
    async (stage) => {
      const original = new Error(`${stage} failed`);
      if (stage === "write")
        vi.mocked(writeFile).mockRejectedValueOnce(original);
      else {
        vi.mocked(writeFile).mockResolvedValueOnce(undefined);
        vi.mocked(rename).mockRejectedValueOnce(original);
      }
      vi.mocked(rm).mockRejectedValueOnce(new Error("cleanup failed"));
      await expect(
        writeExportFileAtomically("/export/稿.txt", Buffer.from("draft"))
      ).rejects.toBe(original);
      expect(rm).toHaveBeenLastCalledWith(expect.stringMatching(/\.part$/u), {
        force: true
      });
    }
  );

  it("does not remove another writer's file after an exclusive-create collision", async () => {
    const original = Object.assign(new Error("exists"), { code: "EEXIST" });
    vi.mocked(writeFile).mockRejectedValueOnce(original);
    vi.mocked(rm).mockClear();
    await expect(
      writeExportFileAtomically("/export/稿.txt", Buffer.from("draft"))
    ).rejects.toBe(original);
    expect(rm).not.toHaveBeenCalled();
  });
});
