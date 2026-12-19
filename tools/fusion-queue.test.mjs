import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { it, expect } from "vitest";
import { reviewCases } from "../scripts/maomao-release/prepare-fusion-cases.mjs";
import { FusionDeskStore } from "../apps/desktop/src/main/fusion-desk-store";
const run = promisify(execFile);
it("builds a non-overwriting single-level queue, deduplicates editions and gates the selected evidence before packing", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fusion-queue-"));
  try {
    const root = join(dir, "txt"),
      file = join(dir, "local.queue.json");
    await mkdir(root);
    const quote = "最后一把木椅留给了空位。";
    const text = `前置说明不应进入选段。\n第一章 茶楼\n${quote}这时，窗外下起了雨。\n第二章 远客\n来人擦掉了袖口的水珠。\n第三章 后院\n他走过长廊点亮了最后一盏灯。`;
    for (const name of ["one.txt", "two.TXT", ".hidden.txt", "ignore.md"])
      await writeFile(join(root, name), text);
    await mkdir(join(root, "child"));
    await writeFile(join(root, "child", "other.txt"), text + "别的故事");
    const args = [
      "scripts/maomao-release/prepare-fusion-cases.mjs",
      "--queue",
      file,
      root
    ];
    const { stdout } = await run(process.execPath, args);
    expect(stdout).toContain("Queued 1 books");
    expect(stdout).not.toContain("one.txt");
    const saved = await readFile(file, "utf8");
    expect(saved).not.toContain(quote);
    expect(saved).not.toContain(root);
    await expect(run(process.execPath, args)).rejects.toThrow();
    expect(await readFile(file, "utf8")).toBe(saved);
    const store = new FusionDeskStore(file, root);
    const { queue } = await store.run({ action: "list" });
    const [book] = queue.books;
    expect(book.pages.map((p) => p.order)).toEqual([2, 3, 4]);
    expect(book.completed).toBe(0);
    const { queue: updated } = await store.run({
      action: "append",
      head: queue.head,
      id: book.id,
      ordinal: 0,
      shelfKey: "b".repeat(64),
      signal: {
        kind: "mystery",
        start: 0,
        length: [...quote].length,
        event: "留座",
        setup: "客满",
        payoff: "空位仍在",
        appeal: "在等待谁",
        focus: "用紧缺位置衬托缺席者的分量",
        follow: ""
      }
    });
    const { queue: kept } = await store.run({
      action: "verdict",
      head: updated.head,
      id: book.id,
      ordinal: 0,
      origin: "model",
      verdict: "keep"
    });
    const { name } = await store.run({ action: "export", head: kept.head });
    const draft = join(dir, name);
    const data = JSON.parse(await readFile(draft, "utf8"));
    Object.assign(data.candidates[0], {
      title: "空座",
      genre: "悬疑",
      author: "测试署名"
    });
    await writeFile(draft, JSON.stringify(data));
    await expect(reviewCases(draft)).rejects.toThrow(/approval/);
    const { catalog } = await reviewCases(draft, false);
    expect(catalog.cases[0].quote).toBe(quote);
    expect(JSON.stringify(catalog)).not.toContain(root);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}, 30000);
