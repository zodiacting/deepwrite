import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  assertWebMigrationBaselineSynced,
  parseArgs,
  resolveReleaseVersion
} from "../scripts/maomao-release/release-win-full.mjs";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));

describe("Windows release version selection", () => {
  it.each([
    ["1.6.8", undefined, "1.6.9"],
    ["1.6.9", undefined, "1.7.0"],
    ["1.9.9", undefined, "2.0.0"],
    ["1.6.9", "1.7.0", "1.7.0"]
  ])("selects a version above %s", (current, requested, expected) => {
    expect(resolveReleaseVersion(current, requested)).toBe(expected);
  });

  it.each([
    ["1.6.9", "1.6.10"],
    ["1.7.0", "1.7.0"],
    ["1.7.0", "1.6.99"],
    ["1.6.9", "1.7"],
    ["1.6.9-beta.1", undefined]
  ])("rejects %s -> %s", (current, requested) => {
    expect(() => resolveReleaseVersion(current, requested)).toThrow();
  });

  it("parses a pinned version and keeps build skipping separate", () => {
    expect(parseArgs(["--version", "1.7.0"])).toMatchObject({
      version: "1.7.0",
      skipBuild: false
    });
    expect(() => parseArgs(["--version"])).toThrow("requires");
    expect(() => parseArgs(["--version=1.7.0", "--skip-build"])).toThrow(
      "cannot be used"
    );
  });

  it("runs full verification only on request and accepts pnpm's separator", () => {
    expect(parseArgs(["--verify"])).toMatchObject({
      verify: true,
      skipBuild: false
    });
    expect(parseArgs([])).toMatchObject({ verify: false });
    expect(parseArgs(["--", "--version", "1.7.1"])).toMatchObject({
      version: "1.7.1"
    });
    expect(() => parseArgs(["--verify", "--skip-build"])).toThrow(
      "--verify cannot be used"
    );
  });

  it("enforces syncing web-migration-checklist.md baseline and change log on every release", async () => {
    const sample = [
      "# Checklist",
      "> **基线版本**：`v2.0.1`（Electron）",
      "### 0.4 迁移前变更登记表",
      "| `2026-12-03` | `v2.0.1` | 同步 | 摘要 | 动作 |",
      "## 1. 仓库现状"
    ].join("\n");

    expect(() =>
      assertWebMigrationBaselineSynced(sample, "2.0.1")
    ).not.toThrow();
    expect(() => assertWebMigrationBaselineSynced(sample, "2.0.2")).toThrow(
      "基线版本未同步至 v2.0.2"
    );
    expect(() =>
      assertWebMigrationBaselineSynced(
        sample.replace(
          "| `2026-12-03` | `v2.0.1` |",
          "| `2026-12-01` | `v1.9.4` |"
        ),
        "2.0.1"
      )
    ).toThrow("第 0.4 节迁移前变更登记表缺少 `v2.0.1` 记录");

    const repoChecklist = await readFile(
      resolve(root, "docs/migration/web-migration-checklist.md"),
      "utf8"
    );
    const repoPackage = JSON.parse(
      await readFile(resolve(root, "package.json"), "utf8")
    );
    expect(() =>
      assertWebMigrationBaselineSynced(repoChecklist, repoPackage.version)
    ).not.toThrow();
  });
});
