import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createStartupLog, type StartupLogDetails } from "./startup-log";

const directories: string[] = [];
function directory() {
  const path = mkdtempSync(join(tmpdir(), "deepwrite-startup-log-"));
  directories.push(path);
  return path;
}
afterEach(() =>
  directories
    .splice(0)
    .forEach((path) => rmSync(path, { recursive: true, force: true }))
);

describe("local startup diagnostics", () => {
  it("records safe error codes without copying exception messages, stacks or arbitrary fields", () => {
    const log = createStartupLog(directory());
    const error = Object.assign(
      new Error("https://example.test/?key=INVALID_TEST_CREDENTIAL"),
      { code: "EACCES", path: "/test/private-document" }
    );
    log.write("workspace.failed", { error });
    log.write("window.failed", {
      error: {
        code: "https://example.test/INVALID_TEST_CREDENTIAL",
        message: "test manuscript"
      }
    });
    log.write("renderer.gone", { reason: "crashed", exitCode: 3 });
    const text = readFileSync(log.path, "utf8");
    expect(text).toContain('"errorCode":"EACCES"');
    expect(text).not.toContain("https://");
    expect(text).not.toContain("INVALID_TEST_CREDENTIAL");
    expect(text).not.toContain("private-document");
    expect(text).not.toContain("test manuscript");
    expect(text).not.toContain('"stack"');
    expect(text).toContain('"reason":"crashed"');
  });

  it("rotates a large log while retaining one previous file", () => {
    const log = createStartupLog(directory());
    writeFileSync(log.path, "x".repeat(513 * 1024));
    writeFileSync(`${log.path}.previous`, "older test log");
    log.write("start");
    expect(readFileSync(`${log.path}.previous`, "utf8")).toHaveLength(
      513 * 1024
    );
    expect(readFileSync(log.path, "utf8")).toContain('"event":"start"');
  });

  it("records only known renderer sources and bounded version strings", () => {
    const log = createStartupLog(directory());
    log.write("renderer.loaded", {
      rendererSource: "local",
      appVersion: "1.6.10"
    });
    log.write("renderer.loaded", {
      rendererSource: "development",
      appVersion: "1.6.10-beta.1+build.2"
    });
    for (const value of [
      "https://example.test/INVALID_TEST_CREDENTIAL",
      "C:\\test\\private-document",
      "1.6.10\nprivate manuscript",
      "1.6.10\n",
      `1.6.10-${"x".repeat(64)}`,
      ["1.6.10"],
      { toString: () => "1.6.10" }
    ]) {
      log.write("renderer.loaded", {
        rendererSource: value,
        appVersion: value
      } as unknown as StartupLogDetails);
    }
    const entries = readFileSync(log.path, "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    expect(entries[0]).toMatchObject({
      rendererSource: "local",
      appVersion: "1.6.10"
    });
    expect(entries[1]).toMatchObject({
      rendererSource: "development",
      appVersion: "1.6.10-beta.1+build.2"
    });
    for (const entry of entries.slice(2)) {
      expect(entry).not.toHaveProperty("rendererSource");
      expect(entry).not.toHaveProperty("appVersion");
    }
  });

  it("never throws when the log directory is unusable", () => {
    const path = join(directory(), "file-not-directory");
    writeFileSync(path, "test");
    expect(() => createStartupLog(path).write("start")).not.toThrow();
  });
});
