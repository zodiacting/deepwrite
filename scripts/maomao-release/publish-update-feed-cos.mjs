import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { join, relative, resolve, sep } from "node:path";
import {
  compareFeedUploads,
  loadCosEnv,
  normalizeUrl,
  resolveReleaseConfig
} from "./release-config.mjs";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const require = createRequire(import.meta.url);

const trim = (value) => String(value ?? "").trim();
const objectKey = (config, relativePath) =>
  [config.cosPrefix, relativePath.replace(/^\/+/, "")]
    .filter(Boolean)
    .join("/");
const md5 = (filePath) =>
  new Promise((resolvePromise, reject) => {
    const hash = createHash("md5");
    createReadStream(filePath)
      .on("data", (chunk) => hash.update(chunk))
      .on("error", reject)
      .on("end", () => resolvePromise(hash.digest("hex")));
  });
const sha256 = async (response) => {
  const hash = createHash("sha256");
  if (!response.body) return "";
  for await (const chunk of response.body) hash.update(chunk);
  return hash.digest("hex");
};
const promisify = (fn, thisArg) => (params) =>
  new Promise((resolvePromise, reject) =>
    fn.call(thisArg, params, (error, data) =>
      error ? reject(error) : resolvePromise(data)
    )
  );

async function walk(dir, base = dir) {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(fullPath, base)));
    else if (entry.isFile())
      files.push({
        fullPath,
        relativePath: relative(base, fullPath).split(sep).join("/")
      });
  }
  return files;
}

async function listAll(getBucket, params) {
  const result = [];
  let marker = "";
  do {
    const page = await getBucket({ ...params, Marker: marker || undefined });
    result.push(...(page.Contents || []));
    marker = page.NextMarker || "";
  } while (marker);
  return result;
}

function loadCosSdk() {
  const candidates = [
    "cos-nodejs-sdk-v5",
    "/Users/pangda/Documents/AIONUI/node_modules/cos-nodejs-sdk-v5",
    "/Users/pangda/Documents/claude/maomaodongman/baobaodongman/node_modules/cos-nodejs-sdk-v5",
    "/Users/pangda/Documents/claude/maomaodongman/baobaodongman/MAOMAO/node_modules/cos-nodejs-sdk-v5"
  ];
  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch {
      // Try the next local installation.
    }
  }
  throw new Error(
    "cos-nodejs-sdk-v5 is unavailable locally; install it with pnpm add -Dw cos-nodejs-sdk-v5"
  );
}

function contentType(pathname) {
  if (/\.ya?ml$/i.test(pathname)) return "text/yaml; charset=utf-8";
  if (/\.json$/i.test(pathname)) return "application/json; charset=utf-8";
  return "application/octet-stream";
}

function cacheControl(pathname) {
  return /^(latest.*\.ya?ml|update\.json|releases\.json)$/i.test(pathname)
    ? "no-cache, no-store, must-revalidate"
    : "public, max-age=31536000, immutable";
}

function parseArgs(argv) {
  const args = { feedDir: "", dryRun: false, cleanupOnly: false, help: false };
  for (const arg of argv) {
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--cleanup-only") args.cleanupOnly = true;
    else if (arg === "--help" || arg === "-h") args.help = true;
    else if (!args.feedDir) args.feedDir = arg;
    else throw new Error(`unknown argument: ${arg}`);
  }
  return args;
}

function extractVersion(key) {
  return (
    key.match(/(?:毛毛写作|DeepWrite)-([0-9][0-9A-Za-z.-]*)-win-/i)?.[1] || ""
  );
}

function compareVersion(left, right) {
  const a = trim(left)
    .split(/[^0-9A-Za-z]+/)
    .filter(Boolean);
  const b = trim(right)
    .split(/[^0-9A-Za-z]+/)
    .filter(Boolean);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if (a[i] === undefined) return -1;
    if (b[i] === undefined) return 1;
    const an = /^\d+$/.test(a[i]);
    const bn = /^\d+$/.test(b[i]);
    if (an && bn && Number(a[i]) !== Number(b[i]))
      return Number(a[i]) - Number(b[i]);
    if (an !== bn) return an ? 1 : -1;
    const compared = a[i].localeCompare(b[i], undefined, {
      sensitivity: "base"
    });
    if (compared) return compared;
  }
  return 0;
}

async function verifyPublicFiles(feedDir, files, config) {
  for (const file of files) {
    const url = normalizeUrl(config.publicBaseUrl, file.relativePath);
    const response = await fetch(`${url}?verify=${Date.now()}`, {
      cache: "no-store"
    });
    if (!response.ok)
      throw new Error(
        `public verification failed (${response.status}): ${url}`
      );
    const expectedSize = (await stat(file.fullPath)).size;
    const contentLength = Number(response.headers.get("content-length") || 0);
    if (contentLength && contentLength !== expectedSize)
      throw new Error(`size mismatch: ${file.relativePath}`);
    if (/\.(exe|msi|dmg|zip|deb|rpm)$/i.test(file.relativePath)) {
      const expectedHash = createHash("sha256");
      for await (const chunk of createReadStream(file.fullPath))
        expectedHash.update(chunk);
      const actualHash = await sha256(response);
      if (actualHash !== expectedHash.digest("hex"))
        throw new Error(`sha256 mismatch: ${file.relativePath}`);
    }
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(
      "Usage: node scripts/maomao-release/publish-update-feed-cos.mjs [feedDir] [--dry-run] [--cleanup-only]"
    );
    return;
  }
  const feedDir = resolve(args.feedDir || join(root, "release-assets"));
  if (!(await stat(feedDir).catch(() => null))?.isDirectory())
    throw new Error(`feed directory not found: ${feedDir}`);
  const envResult = await loadCosEnv(root);
  if (envResult.source)
    console.log(
      `[maomao-xiezuo] COS env source: ${envResult.source}${envResult.sourceKind === "external-env" ? " (project-external fallback)" : ""}`
    );
  const config = resolveReleaseConfig(process.env);
  const files = (await walk(feedDir)).sort(compareFeedUploads);
  if (!files.length) throw new Error(`feed directory is empty: ${feedDir}`);
  const secretId = trim(process.env.COS_SECRET_ID);
  const secretKey = trim(process.env.COS_SECRET_KEY);
  if ((!secretId || !secretKey) && !args.dryRun)
    throw new Error("missing COS env: COS_SECRET_ID / COS_SECRET_KEY");
  if (!secretId || !secretKey) {
    for (const file of files)
      console.log(
        `[maomao-xiezuo] dry-run ${file.relativePath} -> ${objectKey(config, file.relativePath)}`
      );
    console.log(`[maomao-xiezuo] feed: ${config.latestYmlUrl}`);
    return;
  }

  const COS = loadCosSdk();
  const cos = new COS({
    SecretId: secretId,
    SecretKey: secretKey,
    SecurityToken: trim(process.env.COS_SESSION_TOKEN) || undefined,
    Timeout: 60_000
  });
  const putObject = promisify(cos.putObject, cos);
  const getBucket = promisify(cos.getBucket, cos);
  const deleteMultipleObject = promisify(cos.deleteMultipleObject, cos);
  const remoteObjects = await listAll(getBucket, {
    Bucket: config.bucket,
    Region: config.region,
    Prefix: `${config.cosPrefix}/`
  });
  const remoteMap = new Map(
    remoteObjects.map((item) => [trim(item.Key), item])
  );
  let uploaded = 0;
  let skipped = 0;
  if (!args.cleanupOnly) {
    for (const file of files) {
      const key = objectKey(config, file.relativePath);
      const fileStat = await stat(file.fullPath);
      const remote = remoteMap.get(key);
      const etag = trim(remote?.ETag).replace(/^"|"$/g, "");
      const same =
        remote &&
        Number(remote.Size || 0) === fileStat.size &&
        etag &&
        !etag.includes("-") &&
        etag === (await md5(file.fullPath));
      if (same) {
        skipped += 1;
        continue;
      }
      if (args.dryRun) {
        uploaded += 1;
        continue;
      }
      await putObject({
        Bucket: config.bucket,
        Region: config.region,
        Key: key,
        Body: createReadStream(file.fullPath),
        ACL: trim(process.env.MAOMAO_UPDATE_COS_OBJECT_ACL || "public-read"),
        ContentType: contentType(file.relativePath),
        CacheControl: cacheControl(file.relativePath)
      });
      uploaded += 1;
      console.log(`[maomao-xiezuo] uploaded ${file.relativePath}`);
    }
  }

  const installerKeys = [
    ...remoteObjects.map((item) => trim(item.Key)),
    ...files
      .filter((file) => /\.exe$/i.test(file.relativePath))
      .map((file) => objectKey(config, file.relativePath))
  ]
    .filter((key, index, all) => all.indexOf(key) === index)
    .filter((key) => /\.exe$/i.test(key));
  const versions = [
    ...new Set(installerKeys.map(extractVersion).filter(Boolean))
  ].sort((a, b) => compareVersion(b, a));
  const staleVersions = new Set(versions.slice(config.keepReleases));
  const staleKeys = installerKeys
    .filter((key) => staleVersions.has(extractVersion(key)))
    .map((Key) => ({ Key }));
  if (staleKeys.length && !args.dryRun)
    await deleteMultipleObject({
      Bucket: config.bucket,
      Region: config.region,
      Objects: staleKeys,
      Quiet: false
    });
  if (staleKeys.length)
    console.log(
      `[maomao-xiezuo] stale installers ${args.dryRun ? "would be deleted" : "deleted"}: ${staleKeys.length}`
    );
  console.log(
    `[maomao-xiezuo] sync summary: uploaded=${uploaded}, skipped=${skipped}`
  );
  if (!args.dryRun && !args.cleanupOnly) {
    await verifyPublicFiles(feedDir, files, config);
    console.log(`[maomao-xiezuo] verification passed`);
    console.log(`[maomao-xiezuo] latest.yml: ${config.latestYmlUrl}`);
    console.log(`[maomao-xiezuo] update.json: ${config.manifestUrl}`);
    console.log(`[maomao-xiezuo] releases.json: ${config.releasesUrl}`);
  }
}

main().catch((error) => {
  console.error(
    `[maomao-xiezuo] ${error instanceof Error ? error.message : String(error)}`
  );
  process.exitCode = 1;
});
