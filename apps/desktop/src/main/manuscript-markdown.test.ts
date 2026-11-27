import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  loadMarkdownImages,
  markdownHeading,
  markdownWithImages,
  writeMarkdownWithAssets
} from "./manuscript-markdown";
import type { BookImageExportAsset } from "./book-images/export-assets";

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((path) => rm(path, { recursive: true, force: true }))
  );
});
async function temporaryRoot() {
  const root = await mkdtemp(join(tmpdir(), "maomao-markdown-"));
  roots.push(root);
  return root;
}
const path = "images/map-1234abcd.png";
const image = `![地图](${path})`;
const asset: BookImageExportAsset = {
  path,
  bytes: Buffer.from("test-image"),
  ext: "png",
  mimeType: "image/png",
  width: 1,
  height: 1
};
const assets = new Map([[path, asset]]);

describe("portable Markdown image export", () => {
  it("only resolves rendered image lines while preserving fenced and indented examples", async () => {
    const fenced = [
      "````md",
      image,
      "```",
      image,
      "````",
      "~~~",
      image,
      "~~~"
    ].join("\n");
    const indented = `    ${image}\n\t${image}`;
    const content = `${fenced}\n${indented}\n${image}`;
    const loader = vi.fn(async () => ({ assets, missingImages: 0 }));
    const book = { projectType: "short" as const, projectId: "book-test" };
    await loadMarkdownImages(book, [content], loader);
    expect(loader).toHaveBeenCalledWith(book, [image]);
    expect(markdownWithImages(content, assets, "./export.assets")).toBe(
      `${fenced}\n${indented}\n![地图](./export.assets/map-1234abcd.png)`
    );
  });

  it("replaces missing images with readable placeholders and preserves text formatting", () => {
    expect(
      markdownWithImages(
        `**正文**  \r\n\r\n${image}\r\n![](images/missing-1234abcd.png)`,
        undefined,
        "./images"
      )
    ).toBe("**正文**  \n\n[图片：地图]\n[图片]");
    expect(markdownHeading(2, "标题 # * _ [a] `code`\n后文")).toBe(
      "## 标题 \\# \\* \\_ \\[a\\] \\`code\\` 后文"
    );
  });

  it("preserves the old manuscript and removes new assets when building fails", async () => {
    const root = await temporaryRoot();
    const file = join(root, "export.md");
    await writeFile(file, "old manuscript");
    await expect(
      writeMarkdownWithAssets(file, assets, () => {
        throw new Error("build failed");
      })
    ).rejects.toThrow("build failed");
    expect(await readFile(file, "utf8")).toBe("old manuscript");
    expect(await readdir(root)).toEqual(["export.md"]);
  });

  it("cleans staged files and new assets if publishing fails", async () => {
    const root = await temporaryRoot();
    // Renaming a staged regular file over the existing directory must fail.
    await expect(
      writeMarkdownWithAssets(root, assets, () => "new manuscript")
    ).rejects.toThrow();
    expect(await readdir(root)).toEqual([]);
    const parentEntries = await readdir(join(root, ".."));
    expect(parentEntries).not.toContain(`${root.split("/").at(-1)}.assets`);
  });

  it("writes UTF-8 Markdown without creating an empty asset folder", async () => {
    const root = await temporaryRoot();
    const file = join(root, "export.md");
    await writeMarkdownWithAssets(file, new Map(), (link) => {
      expect(link).toBe("");
      return "# 正文\n\n**内容**  \n";
    });
    expect(await readFile(file, "utf8")).toBe("# 正文\n\n**内容**  \n");
    expect(await readdir(root)).toEqual(["export.md"]);
  });
});
