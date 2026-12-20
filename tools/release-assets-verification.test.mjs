import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { compareFeedUploads } from "../scripts/maomao-release/release-config.mjs";
import { verifyReleaseAssets } from "../scripts/maomao-release/verify-release-assets.mjs";
import { packagingRequire } from "../apps/desktop/scripts/package-runtime-files.mjs";
import { packageProvenanceFixture } from "./package-provenance-fixture.mjs";

const fixtures = [];
afterEach(async () => {
  await Promise.all(fixtures.splice(0).map((fixture) => fixture.cleanup()));
});
async function releaseFixture() {
  const f = await packageProvenanceFixture();
  fixtures.push(f);
  const directory = join(f.root, "release-assets");
  await mkdir(directory);
  const installer = "毛毛写作-1.0.0-win-x64-test.exe";
  const bytes = Buffer.from("installer fixture");
  const hash = createHash("sha512").update(bytes).digest("base64");
  await writeFile(join(directory, installer), bytes);
  await writeFile(join(directory, `${installer}.blockmap`), "blockmap");
  await writeFile(
    join(directory, "latest.yml"),
    packagingRequire()("yaml").stringify({
      version: "1.0.0",
      path: installer,
      sha512: hash,
      files: [{ url: installer, sha512: hash, size: bytes.length }]
    })
  );
  await writeFile(
    join(directory, "update.json"),
    JSON.stringify({
      version: "1.0.0",
      feedUrl: "https://example.test/updates"
    })
  );
  await writeFile(
    join(directory, "releases.json"),
    JSON.stringify([
      {
        version: "1.0.0",
        assets: [{ name: installer, url: installer, size: bytes.length }]
      }
    ])
  );
  const verifyInstallerContent = vi.fn(async () => ({
    checkedContentFiles: 10,
    sourceDigest: "source-digest"
  }));
  const verify = () =>
    verifyReleaseAssets(directory, {
      appDirectory: f.app,
      verifyInstallerContent
    });
  return { ...f, directory, installer, verifyInstallerContent, verify };
}

describe("release asset content gate", () => {
  it("uploads both binaries before the manifests and publishes update.json last", () => {
    const files = [
      "update.json",
      "latest.yml",
      "setup.exe",
      "releases.json",
      "setup.exe.blockmap"
    ].map((relativePath) => ({ relativePath }));
    expect(
      files.sort(compareFeedUploads).map((file) => file.relativePath)
    ).toEqual([
      "setup.exe",
      "setup.exe.blockmap",
      "releases.json",
      "latest.yml",
      "update.json"
    ]);
  });

  it("checks the final feed's installer using the same build identity verifier", async () => {
    const f = await releaseFixture();
    await expect(f.verify()).resolves.toMatchObject({
      version: "1.0.0",
      installer: f.installer
    });
    expect(f.verifyInstallerContent).toHaveBeenCalledWith(
      join(f.directory, f.installer),
      f.app
    );
  });
  it("rejects same-size installer corruption before content inspection", async () => {
    const f = await releaseFixture();
    const file = join(f.directory, f.installer);
    const bytes = await readFile(file);
    bytes[0] ^= 1;
    await writeFile(file, bytes);
    await expect(f.verify()).rejects.toThrow("SHA-512 mismatch");
    expect(f.verifyInstallerContent).not.toHaveBeenCalled();
  });
  it("rejects a same-version skip-build after source or output changes", async () => {
    const f = await releaseFixture();
    await f.put("apps/desktop/src/example.ts", "changed but version unchanged");
    await expect(f.verify()).rejects.toThrow(
      "Compile inputs changed since the build"
    );
    expect(f.verifyInstallerContent).not.toHaveBeenCalled();
  });
  it("rejects manifest version drift", async () => {
    const f = await releaseFixture();
    await writeFile(
      join(f.directory, "update.json"),
      JSON.stringify({
        version: "0.9.0",
        feedUrl: "https://example.test/updates"
      })
    );
    await expect(f.verify()).rejects.toThrow("same version");
  });
  it("rejects historical installers accidentally mixed into the current feed", async () => {
    const f = await releaseFixture();
    await writeFile(
      join(f.directory, "毛毛写作-0.9.0-win-x64-test.exe"),
      "old"
    );
    await expect(f.verify()).rejects.toThrow("another build");
  });
  it("propagates installer content mismatch even when metadata hashes are valid", async () => {
    const f = await releaseFixture();
    f.verifyInstallerContent.mockRejectedValue(
      new Error("Packaged runtime content differs")
    );
    await expect(f.verify()).rejects.toThrow("content differs");
  });
});
