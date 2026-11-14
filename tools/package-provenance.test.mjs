import { afterEach, describe, expect, it } from "vitest";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { packageProvenanceFixture } from "./package-provenance-fixture.mjs";
import {
  captureBuildInputs,
  sourceFingerprint,
  stampBuiltRuntime,
  verifyBuildProvenance
} from "../apps/desktop/scripts/build-runtime-provenance.mjs";
import { verifyPackagedRuntime } from "../apps/desktop/scripts/package-runtime-files.mjs";
import { testPackageLayout } from "../apps/desktop/scripts/package-artifact-content.mjs";

const fixtures = [];
afterEach(async () => {
  await Promise.all(fixtures.splice(0).map((fixture) => fixture.cleanup()));
});
async function fixture() {
  const value = await packageProvenanceFixture();
  fixtures.push(value);
  return value;
}

describe("build and packaged content identity", () => {
  it("accepts a complete archive with every compiled file and a matching package identity", async () => {
    const f = await fixture();
    const result = verifyPackagedRuntime(await f.pack(), f.app);
    expect(result.checkedContentFiles).toBe(10);
    expect(result.sourceDigest).toBe(verifyBuildProvenance(f.app).sourceDigest);
    const contents = await readFile(
      join(f.app, "out/build-provenance.json"),
      "utf8"
    );
    expect(contents).not.toContain("export const");
    expect(contents).not.toContain(f.root);
  });

  it.each([
    "out/renderer/assets/lazy-page.js",
    "out/main/index.js",
    "out/renderer/app-icon.png"
  ])("rejects stale bytes at the same packaged filename: %s", async (file) => {
    const f = await fixture();
    const archive = await f.pack((staged) =>
      writeFile(join(staged, file), "stale")
    );
    expect(() => verifyPackagedRuntime(archive, f.app)).toThrow(
      `content differs from the current build: ${file}`
    );
  });

  it.each(["missing", "extra"])(
    "rejects %s lazy Renderer chunks",
    async (kind) => {
      const f = await fixture();
      const archive = await f.pack((staged) =>
        kind === "missing"
          ? rm(join(staged, "out/renderer/assets/lazy-page.js"))
          : writeFile(join(staged, "out/renderer/assets/old-page.js"), "old")
      );
      expect(() => verifyPackagedRuntime(archive, f.app)).toThrow(
        "file inventory differs"
      );
    }
  );

  it("rejects a changed source at the same version and a build changed after stamping", async () => {
    const f = await fixture();
    await f.put("apps/desktop/src/example.ts", "export const value = 2;");
    expect(() => verifyBuildProvenance(f.app)).toThrow(
      "Compile inputs changed since the build"
    );
    f.stamp();
    await f.put("apps/desktop/out/main/index.js", "// overwritten by dev");
    expect(() => verifyBuildProvenance(f.app)).toThrow(
      "Build output changed since provenance"
    );
  });

  it("rejects compile input changes while the build is running", async () => {
    const f = await fixture();
    captureBuildInputs(f.app);
    await f.put("packages/contracts/src/example.ts", "changed");
    expect(() => stampBuiltRuntime(f.app)).toThrow("changed during the build");
  });

  it("does not fingerprint environment files, test changes, Git status or its own stamp", async () => {
    const f = await fixture();
    const before = sourceFingerprint(f.app);
    for (const file of [
      ".env",
      ".env.local",
      "apps/desktop/src/.env",
      "apps/desktop/src/example.test.ts",
      ".git/index"
    ])
      await f.put(file, "DO_NOT_RECORD_PRIVATE_CONTENT");
    f.stamp();
    expect(sourceFingerprint(f.app)).toEqual(before);
    expect(() => verifyBuildProvenance(f.app)).not.toThrow();
    expect(
      await readFile(join(f.app, "out/build-provenance.json"), "utf8")
    ).not.toContain("DO_NOT_RECORD");
  });

  it("rejects unstamped output and a packaged application with a different identity", async () => {
    const f = await fixture();
    const archive = await f.pack((staged) =>
      writeFile(
        join(staged, "package.json"),
        JSON.stringify({ name: "other", version: "1.0.0" })
      )
    );
    expect(() => verifyPackagedRuntime(archive, f.app)).toThrow(
      "identity differs"
    );
    await rm(join(f.app, "out/build-provenance.json"));
    expect(() => verifyBuildProvenance(f.app)).toThrow("provenance is missing");
  });

  it("derives branded artifact, app bundle and executable names from builder configuration", async () => {
    const f = await fixture();
    await f.put(
      "apps/desktop/electron-builder.yml",
      'productName: 毛毛写作\nartifactName: "${productName}-${version}-${os}-${arch}-test.${ext}"\ndirectories:\n  output: release\nlinux:\n  executableName: maomaoxiezuo\n'
    );
    const win = await testPackageLayout(f.app, "win", "x64");
    expect(win.artifact).toBe(
      join(f.app, "release/毛毛写作-1.0.0-win-x64-test.exe")
    );
    expect(win.executable).toBe(
      join(f.app, "release/win-unpacked/毛毛写作.exe")
    );
    const mac = await testPackageLayout(f.app, "mac", "arm64");
    expect(mac.resources).toBe(
      join(f.app, "release/mac-arm64/毛毛写作.app/Contents/Resources")
    );
    const linux = await testPackageLayout(f.app, "linux", "x64");
    expect(linux.artifact).toContain("-linux-amd64-test.deb");
    expect(linux.appImage).toContain("-linux-x86_64-test.AppImage");
    expect(linux.executable).toBe(
      join(f.app, "release/linux-unpacked/maomaoxiezuo")
    );
  });
});
