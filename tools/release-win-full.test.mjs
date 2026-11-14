import { describe, expect, it } from "vitest";
import {
  parseArgs,
  resolveReleaseVersion
} from "../scripts/maomao-release/release-win-full.mjs";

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
});
