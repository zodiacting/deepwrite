import {
  cp,
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  writeFile
} from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeUrl, resolveReleaseConfig } from "./release-config.mjs";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const sourceDir = join(root, "apps/desktop/release");
const outputDir = join(root, "release-assets");

const ensureDir = (path) => mkdir(path, { recursive: true });

const metadataValue = (raw, key) =>
  raw.match(new RegExp(`^${key}:\\s*['"]?([^'"\\n]+)['"]?$`, "m"))?.[1]?.trim();

const parseReleaseNotes = () => {
  const raw = process.env.MAOMAO_UPDATE_RELEASE_NOTES_JSON?.trim();
  if (!raw) return [];
  const parsed = JSON.parse(raw);
  if (
    !Array.isArray(parsed) ||
    parsed.some((item) => typeof item !== "string")
  ) {
    throw new Error(
      "MAOMAO_UPDATE_RELEASE_NOTES_JSON must be a JSON string array"
    );
  }
  return parsed;
};

async function main() {
  if (!existsSync(sourceDir))
    throw new Error(`build output directory not found: ${sourceDir}`);
  const entries = await readdir(sourceDir, { withFileTypes: true });
  const installers = entries.filter(
    (entry) => entry.isFile() && /\.exe$/i.test(entry.name)
  );
  if (installers.length === 0)
    throw new Error(`no Windows installer found in ${sourceDir}`);
  const latestPath = join(sourceDir, "latest.yml");
  if (!existsSync(latestPath))
    throw new Error(`missing updater metadata: ${latestPath}`);

  const latest = await readFile(latestPath, "utf8");
  const version = metadataValue(latest, "version");
  const releaseDate =
    metadataValue(latest, "releaseDate") || new Date().toISOString();
  const referencedPath =
    metadataValue(latest, "path") ||
    latest.match(/^\s*-\s*url:\s*(.+)$/m)?.[1]?.trim();
  if (!version || !referencedPath)
    throw new Error("latest.yml must contain version and path/url");
  if (
    basename(referencedPath) !== referencedPath ||
    !/\.exe$/i.test(referencedPath) ||
    !existsSync(join(sourceDir, referencedPath))
  ) {
    throw new Error(
      `latest.yml references missing installer: ${referencedPath}`
    );
  }
  // Historical installers stay in the build directory, never in this release's feed.
  await rm(outputDir, { recursive: true, force: true });
  await ensureDir(outputDir);
  for (const name of [
    referencedPath,
    `${referencedPath}.blockmap`,
    "latest.yml"
  ])
    await cp(join(sourceDir, name), join(outputDir, name));

  const config = resolveReleaseConfig(process.env);
  const assets = [];
  for (const entry of await readdir(outputDir, { withFileTypes: true })) {
    if (!entry.isFile() || !/\.(exe|msi|dmg|zip|deb|rpm)$/i.test(entry.name))
      continue;
    assets.push({
      name: entry.name,
      url: entry.name,
      size: (await stat(join(outputDir, entry.name))).size
    });
  }
  assets.sort((left, right) => left.name.localeCompare(right.name));
  const releaseNotes = parseReleaseNotes();
  const publishedAt = new Date(releaseDate).toISOString();
  const releasePage = normalizeUrl(config.publicBaseUrl, `v${version}`);

  await writeFile(
    join(outputDir, "releases.json"),
    `${JSON.stringify(
      [
        {
          version,
          tag_name: `v${version}`,
          name: `v${version}`,
          body: releaseNotes.join("\n"),
          html_url: releasePage,
          published_at: publishedAt,
          prerelease: false,
          draft: false,
          assets
        }
      ],
      null,
      2
    )}\n`
  );
  await writeFile(
    join(outputDir, "update.json"),
    `${JSON.stringify(
      {
        schemaVersion: 1,
        enabled: true,
        channel: "stable",
        version,
        title: `毛毛写作 ${version}`,
        publishedAt,
        releaseNotes,
        mandatory: false,
        minimumSupportedVersion:
          process.env.MAOMAO_UPDATE_MINIMUM_SUPPORTED_VERSION || "1.0.0",
        releasePage,
        feedUrl: config.publicBaseUrl
      },
      null,
      2
    )}\n`
  );

  console.log(`Prepared ${outputDir}`);
  console.log(`Version: ${version}`);
  console.log(`Installer: ${basename(referencedPath)}`);
}

main().catch((error) => {
  console.error(
    `[maomao-release] ${error instanceof Error ? error.message : String(error)}`
  );
  process.exitCode = 1;
});
