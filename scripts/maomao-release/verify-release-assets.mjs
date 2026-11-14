import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, readdir, stat } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { packagingRequire } from "../../apps/desktop/scripts/package-runtime-files.mjs";
import { verifyBuildProvenance } from "../../apps/desktop/scripts/build-runtime-provenance.mjs";
import { verifyWindowsInstallerContent } from "../../apps/desktop/scripts/package-artifact-content.mjs";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const readJson = async (path) => JSON.parse(await readFile(path, "utf8"));

function localAsset(directory, name) {
  if (
    typeof name !== "string" ||
    !name ||
    basename(name) !== name ||
    /[\\/]/.test(name)
  )
    throw new Error(`Release asset must be a local filename: ${name}`);
  return join(directory, name);
}

async function sha512(file) {
  const hash = createHash("sha512");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("base64");
}

export async function verifyReleaseAssets(
  outputDir,
  {
    appDirectory = join(root, "apps/desktop"),
    verifyInstallerContent = verifyWindowsInstallerContent
  } = {}
) {
  const provenance = verifyBuildProvenance(appDirectory);
  const { parse } = packagingRequire()("yaml");
  const latest = parse(await readFile(join(outputDir, "latest.yml"), "utf8"));
  const referenced = latest.path ?? latest.files?.[0]?.url;
  const installer = localAsset(outputDir, referenced);
  if (!/\.exe$/i.test(referenced))
    throw new Error("latest.yml must reference a Windows installer");
  const installerStat = await stat(installer);
  if (!installerStat.isFile() || installerStat.size === 0)
    throw new Error(`Missing or empty installer: ${referenced}`);
  const actualHash = await sha512(installer);
  if (latest.sha512 !== actualHash)
    throw new Error("latest.yml installer SHA-512 mismatch");
  if (
    !Array.isArray(latest.files) ||
    latest.files.length !== 1 ||
    latest.files[0].url !== referenced ||
    latest.files[0].sha512 !== actualHash ||
    latest.files[0].size !== installerStat.size
  )
    throw new Error("latest.yml file metadata does not match the installer");
  const update = await readJson(join(outputDir, "update.json"));
  const releases = await readJson(join(outputDir, "releases.json"));
  if (
    !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(update.version) ||
    latest.version !== provenance.appVersion ||
    update.version !== latest.version ||
    !Array.isArray(releases) ||
    releases[0]?.version !== latest.version
  )
    throw new Error(
      "Release manifests and current build must have the same version"
    );
  if (!/^https:\/\//.test(update.feedUrl))
    throw new Error("update.json feedUrl must use HTTPS");
  const assets = releases[0].assets;
  if (
    !Array.isArray(assets) ||
    !assets.some((asset) => asset.url === referenced)
  )
    throw new Error("releases.json has no current Windows installer asset");
  for (const asset of assets) {
    const assetPath = localAsset(outputDir, asset.url);
    const assetStat = await stat(assetPath);
    if (
      !assetStat.isFile() ||
      assetStat.size !== asset.size ||
      asset.name !== asset.url
    )
      throw new Error(`Release asset mismatch: ${asset.url}`);
    if (/\.exe$/i.test(asset.url) && asset.url !== referenced)
      throw new Error(
        `Current release includes a different installer: ${asset.url}`
      );
  }
  const blockmap = `${referenced}.blockmap`;
  if (!(await stat(localAsset(outputDir, blockmap))).size)
    throw new Error("Installer blockmap is empty");
  const allowed = new Set([
    referenced,
    blockmap,
    "latest.yml",
    "update.json",
    "releases.json"
  ]);
  for (const file of await readdir(outputDir, { withFileTypes: true })) {
    if (
      file.isFile() &&
      /\.(exe|blockmap)$/i.test(file.name) &&
      !allowed.has(file.name)
    )
      throw new Error(
        `Release directory contains an installer from another build: ${file.name}`
      );
  }
  const inventory = await verifyInstallerContent(installer, appDirectory);
  console.log(
    `RELEASE_INSTALLER_CONTENT_OK checkedContentFiles=${inventory.checkedContentFiles} sourceDigest=${inventory.sourceDigest}`
  );
  return {
    version: latest.version,
    installer: referenced,
    sha512: actualHash,
    ...inventory
  };
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  const outputDir = resolve(process.argv[2] || join(root, "release-assets"));
  verifyReleaseAssets(outputDir)
    .then(() => {
      console.log(`Release assets verified: ${outputDir}`);
    })
    .catch((error) => {
      console.error(
        `[maomao-release] ${error instanceof Error ? error.message : String(error)}`
      );
      process.exitCode = 1;
    });
}
