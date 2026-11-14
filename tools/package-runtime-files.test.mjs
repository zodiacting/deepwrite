import { describe, expect, it } from "vitest";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { beforeBuild } from "../apps/desktop/scripts/electron-builder-before-build.cjs";
import { packageProvenanceFixture } from "./package-provenance-fixture.mjs";
import {
  REQUIRED_RUNTIME_FILES,
  validateRuntimeFiles
} from "../apps/desktop/scripts/package-runtime-files.mjs";

describe("packaged Core storage worker inventory", () => {
  it("blocks packaging a broken build before skipping the dependency copy", async () => {
    const fixture = await packageProvenanceFixture();
    const appDir = fixture.app;
    try {
      for (const file of REQUIRED_RUNTIME_FILES) {
        if (file === "package.json") continue;
        await mkdir(dirname(join(appDir, file)), { recursive: true });
        await writeFile(join(appDir, file), "");
      }
      const entry = join(appDir, "out/main/index.js");
      await writeFile(entry, 'import { fromBuffer } from "yauzl";');
      await expect(beforeBuild({ appDir })).rejects.toThrow(
        "dependency must be bundled: yauzl"
      );
      await writeFile(entry, 'import { app } from "electron";');
      fixture.stamp();
      await expect(beforeBuild({ appDir })).resolves.toBe(false);
    } finally {
      await fixture.cleanup();
    }
  });
  it.each([
    'import { fromBuffer } from "yauzl";',
    'export { fromBuffer } from "yauzl";',
    'const zip = import("yauzl");',
    'const zip = require("yauzl");',
    'const zip = __require("yauzl");'
  ])("rejects an unbundled runtime dependency: %s", (source) => {
    const chunk = "out/main/chunks/cloud-skills.js";
    expect(() =>
      validateRuntimeFiles([...REQUIRED_RUNTIME_FILES, chunk], (file) =>
        file === "out/main/index.js"
          ? 'import "./chunks/cloud-skills.js";'
          : file === chunk
            ? source
            : ""
      )
    ).toThrow(`dependency must be bundled: yauzl (from ${chunk})`);
  });
  it("allows Electron, Node built-ins and guarded optional native probes", () => {
    expect(() =>
      validateRuntimeFiles(
        REQUIRED_RUNTIME_FILES,
        () => `
        import { app } from "electron";
        import "electron/main";
        import "node:sqlite";
        import "fs/promises";
        const stream = __require("stream");
        try { require("@napi-rs/canvas"); } catch {}
      `
      )
    ).not.toThrow();
  });
  it("rejects a required dependency inside a function declared in a try block", () => {
    expect(() =>
      validateRuntimeFiles(
        REQUIRED_RUNTIME_FILES,
        () => 'try { function load() { return require("yauzl"); } } catch {}'
      )
    ).toThrow("dependency must be bundled: yauzl");
  });
  it("requires the window icon in the packaged renderer directory", () => {
    expect(() =>
      validateRuntimeFiles(
        REQUIRED_RUNTIME_FILES.filter((file) => !file.endsWith("app-icon.png")),
        () => ""
      )
    ).toThrow("out/renderer/app-icon.png");
  });
  it("requires the nested worker entry in addition to the existing three utilities", () => {
    expect(() =>
      validateRuntimeFiles(
        REQUIRED_RUNTIME_FILES.filter(
          (file) => !file.includes("conversation-storage")
        ),
        () => ""
      )
    ).toThrow("conversation-storage/worker-entry.js");
  });
  it("follows relative shared chunks from the nested worker and rejects an omitted dependency", () => {
    const worker = "out/main/utilities/conversation-storage/worker-entry.js";
    const sources = new Map([
      [worker, 'import { Database } from "../../chunks/storage.js";'],
      ["out/main/chunks/storage.js", 'import "./codec.js";']
    ]);
    expect(() =>
      validateRuntimeFiles(
        REQUIRED_RUNTIME_FILES,
        (file) => sources.get(file) ?? ""
      )
    ).toThrow("out/main/chunks/storage.js");
    expect(() =>
      validateRuntimeFiles(
        [...REQUIRED_RUNTIME_FILES, "out/main/chunks/storage.js"],
        (file) => sources.get(file) ?? ""
      )
    ).toThrow("out/main/chunks/codec.js");
    expect(
      validateRuntimeFiles(
        [
          ...REQUIRED_RUNTIME_FILES,
          "out/main/chunks/storage.js",
          "out/main/chunks/codec.js"
        ],
        (file) => sources.get(file) ?? ""
      ).checkedModules
    ).toBe(8);
  });
  it("ignores documentation import examples while checking executable module edges", () => {
    expect(
      validateRuntimeFiles(
        REQUIRED_RUNTIME_FILES,
        () => "/** @param {import('./request').default} value */"
      ).checkedModules
    ).toBe(6);
  });
});
