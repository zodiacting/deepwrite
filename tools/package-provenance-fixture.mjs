import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  REQUIRED_RUNTIME_FILES,
  packagingRequire
} from "../apps/desktop/scripts/package-runtime-files.mjs";
import {
  captureBuildInputs,
  stampBuiltRuntime
} from "../apps/desktop/scripts/build-runtime-provenance.mjs";

export async function packageProvenanceFixture() {
  const root = await mkdtemp(join(tmpdir(), "maomaoxiezuo-package-test-"));
  const app = join(root, "apps/desktop");
  const put = async (file, content) => {
    await mkdir(dirname(join(root, file)), { recursive: true });
    await writeFile(join(root, file), content);
  };
  const metadata = {
    name: "@example/desktop",
    version: "1.0.0",
    main: "out/main/index.js"
  };
  for (const file of ["package.json", "apps/desktop/package.json"])
    await put(file, JSON.stringify(metadata));
  for (const file of [
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    "tsconfig.base.json",
    "apps/desktop/electron.vite.config.ts",
    "apps/desktop/tsconfig.node.json",
    "apps/desktop/tsconfig.web.json"
  ])
    await put(file, "{}");
  for (const directory of [
    "apps/desktop/src",
    "packages/contracts/src",
    "packages/pi-runtime-adapter/src",
    "packages/shared/src",
    "apps/desktop/scripts"
  ])
    await put(`${directory}/example.ts`, "export const value = 1;");
  for (const file of REQUIRED_RUNTIME_FILES.filter(
    (file) => file !== "package.json"
  ))
    await put(`apps/desktop/${file}`, "");
  await put(
    "apps/desktop/out/renderer/assets/lazy-page.js",
    'export const value = "current";'
  );
  const stamp = () => {
    captureBuildInputs(app);
    return stampBuiltRuntime(app);
  };
  stamp();
  const archive = join(root, "app.asar");
  const pack = async (change) => {
    const staged = join(root, "archive-source");
    const files = [
      ...REQUIRED_RUNTIME_FILES,
      "out/renderer/assets/lazy-page.js",
      "out/build-provenance.json"
    ];
    await rm(staged, { recursive: true, force: true });
    for (const file of files) {
      await mkdir(dirname(join(staged, file)), { recursive: true });
      await writeFile(join(staged, file), await readFile(join(app, file)));
    }
    if (change) await change(staged);
    const asar = packagingRequire()("@electron/asar");
    await asar.createPackage(staged, archive);
    // @electron/asar resolves createPackage when the write stream is ended,
    // not when its bytes have flushed. Wait for every entry so a reader in a
    // loaded test run never observes a partially written archive.
    const expectedFiles = files.filter((file) =>
      existsSync(join(staged, file))
    );
    for (let attempt = 0; attempt < 500; attempt += 1) {
      asar.uncacheAll();
      try {
        const entries = new Set(asar.listPackage(archive));
        const complete = (
          await Promise.all(
            expectedFiles.map(async (file) => {
              if (!entries.has(`/${file}`)) return false;
              const expected = await readFile(join(staged, file));
              return asar.extractFile(archive, file).equals(expected);
            })
          )
        ).every(Boolean);
        if (complete) {
          asar.uncacheAll();
          return archive;
        }
      } catch {
        // The header or file data is still flushing; retry below.
      }
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 10));
    }
    throw new Error(`ASAR archive did not finish writing: ${archive}`);
  };
  return {
    root,
    app,
    put,
    stamp,
    pack,
    archive,
    cleanup: () => rm(root, { recursive: true, force: true })
  };
}
