import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolve } from "node:path";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));

const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));
const writeJson = async (path, value) =>
  writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
const compareVersions = (left, right) =>
  left === right ? 0 : left > right ? 1 : -1;

export function resolveReleaseVersion(currentVersion, requestedVersion) {
  const pattern = /^(\d+)\.(\d+)\.(\d+)$/;
  const current = String(currentVersion);
  const match = current.match(pattern);
  if (!match) throw new Error(`only stable semver is supported: ${current}`);

  if (requestedVersion !== undefined) {
    if (!pattern.test(requestedVersion))
      throw new Error(`only stable semver is supported: ${requestedVersion}`);
    if (compareVersions(requestedVersion, current) <= 0)
      throw new Error(
        `release version must sort after ${current}: ${requestedVersion}`
      );
    return requestedVersion;
  }

  const [, major, minor, patch] = match;
  const candidates = [
    `${major}.${minor}.${Number(patch) + 1}`,
    `${major}.${Number(minor) + 1}.0`,
    `${Number(major) + 1}.0.0`
  ];
  const next = candidates.find(
    (candidate) => compareVersions(candidate, current) > 0
  );
  if (!next)
    throw new Error(
      `unable to create a higher character-ordered version after ${current}`
    );
  return next;
}

export function assertWebMigrationBaselineSynced(
  checklistMarkdown,
  targetVersion
) {
  const versionTag = `\`v${targetVersion}\``;
  const headerPattern = new RegExp(
    `^>\\s*\\*\\*基线版本\\*\\*：\`v${targetVersion.replaceAll(".", "\\.")}\``,
    "m"
  );
  if (!headerPattern.test(checklistMarkdown)) {
    throw new Error(
      `docs/migration/web-migration-checklist.md 基线版本未同步至 v${targetVersion}（请先更新顶部 "**基线版本**：${versionTag}" 及第 0.4 节变更登记表后再发布）`
    );
  }
  const logSection =
    checklistMarkdown.split("### 0.4")[1]?.split("\n## ")[0] ?? "";
  if (!logSection.includes(versionTag)) {
    throw new Error(
      `docs/migration/web-migration-checklist.md 第 0.4 节迁移前变更登记表缺少 ${versionTag} 记录，请先补齐后再发布`
    );
  }
}

export function parseArgs(argv) {
  const options = {
    skipBuild: false,
    verify: false,
    keepInstallers: "5",
    help: false
  };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--") continue;
    if (argv[i] === "--skip-build") options.skipBuild = true;
    else if (argv[i] === "--verify") options.verify = true;
    else if (argv[i] === "--help" || argv[i] === "-h") options.help = true;
    else if (argv[i] === "--keep-installers")
      options.keepInstallers = argv[++i];
    else if (argv[i].startsWith("--keep-installers="))
      options.keepInstallers = argv[i].split("=", 2)[1];
    else if (argv[i] === "--version") options.version = argv[++i];
    else if (argv[i].startsWith("--version="))
      options.version = argv[i].split("=", 2)[1];
    else throw new Error(`unknown argument: ${argv[i]}`);
  }
  if (options.version === undefined && argv.includes("--version"))
    throw new Error("--version requires a stable semver value");
  if (options.skipBuild && options.version !== undefined)
    throw new Error("--version cannot be used with --skip-build");
  if (options.skipBuild && options.verify)
    throw new Error("--verify cannot be used with --skip-build");
  if (
    !/^\d+$/.test(options.keepInstallers) ||
    Number(options.keepInstallers) <= 0
  )
    throw new Error("--keep-installers requires a positive integer");
  return options;
}

const run = (command, args, env = process.env) => {
  console.log(`\n==> ${command} ${args.join(" ")}`);
  execFileSync(command, args, { cwd: root, env, stdio: "inherit" });
};

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(
      "Usage: pnpm release:win:full [--version 1.7.1] [--verify] [--skip-build] [--keep-installers=5]"
    );
    return;
  }
  const env = {
    ...process.env,
    MAOMAO_UPDATE_KEEP_RELEASES: options.keepInstallers
  };
  const rootPackagePath = resolve(root, "package.json");
  const desktopPackagePath = resolve(root, "apps/desktop/package.json");
  const updateManifestPath = resolve(root, "update.json");
  const webChecklistPath = resolve(
    root,
    "docs/migration/web-migration-checklist.md"
  );
  const originalRootPackage = await readJson(rootPackagePath);
  const originalDesktopPackage = await readJson(desktopPackagePath);
  const originalUpdateManifest = await readFile(updateManifestPath, "utf8");
  const webChecklistMarkdown = await readFile(webChecklistPath, "utf8");
  let bumped = false;
  try {
    if (!options.skipBuild) {
      if (originalRootPackage.version !== originalDesktopPackage.version)
        throw new Error("root and desktop package versions must match");
      const nextVersion = resolveReleaseVersion(
        originalRootPackage.version,
        options.version
      );
      assertWebMigrationBaselineSynced(webChecklistMarkdown, nextVersion);
      await writeJson(rootPackagePath, {
        ...originalRootPackage,
        version: nextVersion
      });
      await writeJson(desktopPackagePath, {
        ...originalDesktopPackage,
        version: nextVersion
      });
      bumped = true;
      run("pnpm", [options.verify ? "verify" : "build"], env);
      run(
        "pnpm",
        [
          "--filter",
          "@maomaoxiezuo/desktop",
          "exec",
          "electron-builder",
          "--config",
          "electron-builder.yml",
          "--win",
          "nsis",
          "--x64",
          "--publish",
          "never"
        ],
        env
      );
    } else {
      assertWebMigrationBaselineSynced(
        webChecklistMarkdown,
        originalRootPackage.version
      );
    }
    run("pnpm", ["release:prepare:win"], env);
    run("pnpm", ["release:verify:assets"], env);
    await writeFile(
      updateManifestPath,
      await readFile(resolve(root, "release-assets/update.json"), "utf8")
    );
    run("pnpm", ["release:publish:cos", "release-assets"], env);
    console.log("\nRelease complete.");
  } catch (error) {
    if (bumped) {
      await writeJson(rootPackagePath, originalRootPackage);
      await writeJson(desktopPackagePath, originalDesktopPackage);
      await writeFile(updateManifestPath, originalUpdateManifest);
      console.log("Build failed; package versions restored.");
    }
    throw error;
  }
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  main().catch((error) => {
    console.error(
      `[maomao-release] ${error instanceof Error ? error.stack || error.message : String(error)}`
    );
    process.exitCode = 1;
  });
}
