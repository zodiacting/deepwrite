import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const BUILD_PROVENANCE_FILE = "out/build-provenance.json";
const appDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const digest = (value) => createHash("sha256").update(value).digest("hex");
const capturePath = (app) =>
  join(app, "node_modules/.cache/maomaoxiezuo-build-inputs.json");

function filesBelow(directory, prefix = "") {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = join(prefix, entry.name);
    if (entry.name.startsWith(".")) return [];
    if (entry.isDirectory())
      return filesBelow(join(directory, entry.name), file);
    if (!entry.isFile())
      throw new Error(`Build input is not a regular file: ${file}`);
    return [file.replaceAll("\\", "/")];
  });
}

export function runtimeFileDigests(app) {
  return Object.fromEntries(
    filesBelow(join(app, "out"))
      .map((file) => `out/${file}`)
      .filter((file) => file !== BUILD_PROVENANCE_FILE)
      .sort()
      .map((file) => [file, digest(readFileSync(join(app, file)))])
  );
}

/** Only compile inputs are hashed. No environment files, Git state or user data are read. */
export function sourceFingerprint(app) {
  const root = resolve(app, "../..");
  const fixed = [
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    "tsconfig.base.json",
    "apps/desktop/package.json",
    "apps/desktop/electron.vite.config.ts",
    "apps/desktop/tsconfig.node.json",
    "apps/desktop/tsconfig.web.json"
  ];
  const trees = [
    "apps/desktop/src",
    "packages/contracts/src",
    "packages/pi-runtime-adapter/src",
    "packages/shared/src"
  ];
  const inputs = [
    ...fixed,
    ...trees.flatMap((tree) =>
      filesBelow(join(root, tree)).map((file) => `${tree}/${file}`)
    ),
    // Vite's config imports local build plugins; ignore smoke fixtures and test scripts.
    ...filesBelow(join(app, "scripts"))
      .filter((file) =>
        /^(?:i18n-resources|dev-server-lifecycle|build-runtime-provenance)\.[cm]?[jt]s$/.test(
          file
        )
      )
      .map((file) => `apps/desktop/scripts/${file}`)
  ].filter(
    (file) => !/(?:\.test\.|\.spec\.|test-support|\/__tests__\/)/.test(file)
  );
  const hash = createHash("sha256");
  for (const file of inputs.sort()) {
    hash.update(`${file}\0${digest(readFileSync(join(root, file)))}\n`);
  }
  return { sourceDigest: hash.digest("hex"), sourceFiles: inputs.length };
}

function identity(app) {
  const metadata = JSON.parse(readFileSync(join(app, "package.json"), "utf8"));
  const root = JSON.parse(
    readFileSync(join(app, "../../package.json"), "utf8")
  );
  if (metadata.version !== root.version)
    throw new Error("Root and desktop versions must match.");
  return { name: metadata.name, version: metadata.version };
}

export function captureBuildInputs(app) {
  const capture = { ...identity(app), ...sourceFingerprint(app) };
  mkdirSync(dirname(capturePath(app)), { recursive: true });
  writeFileSync(capturePath(app), JSON.stringify(capture));
  return capture;
}

export function stampBuiltRuntime(app) {
  const captured = JSON.parse(readFileSync(capturePath(app), "utf8"));
  const current = { ...identity(app), ...sourceFingerprint(app) };
  if (JSON.stringify(captured) !== JSON.stringify(current))
    throw new Error(
      "Compile inputs changed during the build. Run pnpm build again."
    );
  const runtimeFiles = runtimeFileDigests(app);
  if (!Object.keys(runtimeFiles).length)
    throw new Error("Build output is empty.");
  const { version: appVersion, ...inputs } = current;
  const stamp = {
    format: "maomaoxiezuo-build-provenance",
    version: 1,
    appVersion,
    ...inputs,
    runtimeFiles
  };
  writeFileSync(
    join(app, BUILD_PROVENANCE_FILE),
    `${JSON.stringify(stamp, null, 2)}\n`
  );
  return stamp;
}

export function verifyBuildProvenance(app) {
  let stamp;
  try {
    stamp = JSON.parse(readFileSync(join(app, BUILD_PROVENANCE_FILE), "utf8"));
  } catch {
    throw new Error(
      "Build provenance is missing or invalid. Run pnpm build before packaging or releasing."
    );
  }
  const current = identity(app);
  if (
    stamp.format !== "maomaoxiezuo-build-provenance" ||
    stamp.version !== 1 ||
    stamp.appVersion !== current.version ||
    stamp.name !== current.name
  )
    throw new Error(
      "Build provenance identity does not match the current package. Run pnpm build."
    );
  if (stamp.sourceDigest !== sourceFingerprint(app).sourceDigest)
    throw new Error(
      "Compile inputs changed since the build, even if the version is unchanged. Run pnpm build."
    );
  const actual = runtimeFileDigests(app);
  const recorded = stamp.runtimeFiles;
  if (!recorded || JSON.stringify(actual) !== JSON.stringify(recorded)) {
    const files = new Set([
      ...Object.keys(actual),
      ...Object.keys(recorded ?? {})
    ]);
    const changed = [...files].find(
      (file) => actual[file] !== recorded?.[file]
    );
    throw new Error(
      `Build output changed since provenance was recorded: ${changed ?? "file inventory"}. Run pnpm build.`
    );
  }
  return stamp;
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  const action = process.argv[2];
  if (action === "capture") captureBuildInputs(appDirectory);
  else if (action === "stamp") stampBuiltRuntime(appDirectory);
  else if (action === "verify") verifyBuildProvenance(appDirectory);
  else
    throw new Error(
      "Usage: node scripts/build-runtime-provenance.mjs <capture|stamp|verify>"
    );
  console.log(
    `BUILD_PROVENANCE_OK action=${action} app=${relative(process.cwd(), appDirectory) || "."}`
  );
}
