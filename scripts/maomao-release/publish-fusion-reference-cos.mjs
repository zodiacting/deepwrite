import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { runnerImport } from "vite";
import { assertBucketPrivateForWrites } from "./publish-fusion-library-cos.mjs";
import { loadCosEnv, resolveReleaseConfig } from "./release-config.mjs";
import {
  listBookFiles,
  sha256,
  stagePackage
} from "./fusion-reference-package.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const DEFAULT_PREFIX = "private/fusion-reference-library/v1";
const MAX_CATALOG_BYTES = 8 * 1024 * 1024;
const trim = (value) => String(value ?? "").trim();
const promisify = (fn, target) => (params) =>
  new Promise((resolvePromise, reject) =>
    fn.call(target, params, (error, value) =>
      error ? reject(error) : resolvePromise(value)
    )
  );

export function parseArgs(argv) {
  const args = {
    booksDir: join(process.env.HOME || tmpdir(), "小说例子", "1216"),
    version: "1.0.0",
    dryRun: false,
    concurrency: process.env.MAOMAO_FUSION_REFERENCE_CONCURRENCY ?? "20"
  };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === "--dry-run") args.dryRun = true;
    else if (value === "--concurrency") {
      const next = argv[++index];
      if (next === undefined) throw new Error("--concurrency 需要参数。");
      args.concurrency = next;
    } else if (["--books-dir", "--queue", "--version"].includes(value)) {
      const next = argv[++index];
      if (!next) throw new Error(`${value} 需要参数。`);
      if (value === "--books-dir") args.booksDir = resolve(next);
      if (value === "--queue") args.queue = resolve(next);
      if (value === "--version") args.version = next;
    } else throw new Error(`未知参数：${value}`);
  }
  args.concurrency = Number(args.concurrency);
  if (
    !Number.isInteger(args.concurrency) ||
    args.concurrency < 1 ||
    args.concurrency > 32
  )
    throw new Error("concurrency 必须是 1 到 32 的整数。");
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u.test(args.version))
    throw new Error("version 必须符合语义化版本格式。");
  return args;
}

function prefixFromEnv() {
  const prefix = trim(
    process.env.MAOMAO_FUSION_REFERENCE_COS_PREFIX || DEFAULT_PREFIX
  ).replace(/^\/+|\/+$/gu, "");
  if (
    !(prefix === "private/fusion-reference-library" || prefix.startsWith("private/fusion-reference-library/")) ||
    prefix.split("/").includes("..") ||
    prefix.startsWith("updates/")
  )
    throw new Error(
      "官方参考书库前缀必须位于 private/ 下，不能使用公网 updates/。"
    );
  return prefix;
}

async function loadSourceRuntime() {
  const load = async (relative) =>
    (
      await runnerImport(
        fileURLToPath(new URL(`../../${relative}.ts`, import.meta.url)),
        {
          configFile: false,
          envDir: false
        }
      )
    ).module;
  const [{ readLongBookAnalysisSource }, { editionId }] = await Promise.all([
    load("apps/desktop/src/extras/agents/sources/long-book-source-reader"),
    load("apps/desktop/src/main/fusion-desk-store")
  ]);
  return {
    readSource: (path) => readLongBookAnalysisSource("txt", path),
    getEditionId: editionId
  };
}

function keyUrl(bucket, region, key) {
  const encoded = key.split("/").map(encodeURIComponent).join("/");
  return `https://${bucket}.cos.${region}.myqcloud.com/${encoded}`;
}

export async function assertAnonymous403(url, fetcher = fetch) {
  const response = await fetcher(url, {
    method: "GET",
    redirect: "error",
    cache: "no-store"
  });
  await response.body?.cancel().catch(() => undefined);
  if (response.status !== 403)
    throw new Error(
      `私有对象匿名 GET 必须返回 403，实际为 ${response.status}。`
    );
  return true;
}

export function assertObjectAclPrivate(acl, key) {
  const grants = JSON.stringify(acl?.Grants ?? acl ?? "");
  if (/allusers|anyone/iu.test(grants))
    throw new Error(`COS 已有对象存在匿名公开 ACL，拒绝继续发布：${key}`);
}

async function responseBody(result) {
  return Buffer.isBuffer(result.Body)
    ? result.Body
    : Buffer.from(result.Body ?? "");
}

async function readCurrentRelease(getObject, bucket, region, manifestKey) {
  try {
    const result = await getObject({
      Bucket: bucket,
      Region: region,
      Key: manifestKey
    });
    const manifest = JSON.parse((await responseBody(result)).toString("utf8"));
    if (manifest.schemaVersion !== 1 || !Number.isInteger(manifest.releaseSeq))
      throw new Error("当前参考书库 manifest 格式无效。");
    return manifest;
  } catch (error) {
    if (
      [404, "404", "NoSuchKey"].includes(error?.statusCode) ||
      error?.code === "NoSuchKey"
    )
      return null;
    throw error;
  }
}

export async function buildLocalPackage({
  args,
  releaseSeq = 1,
  sourceScenes,
  readSource,
  getEditionId,
  stagingDir
}) {
  const prefix = prefixFromEnv();
  const names = await listBookFiles(args.booksDir, args.queue);
  const result = await stagePackage({
    directory: args.booksDir,
    names,
    prefix,
    stagingDir,
    scenes: sourceScenes,
    readSource,
    getEditionId
  });
  const publishedAt = new Date().toISOString();
  const catalog = {
    schemaVersion: 1,
    releaseSeq,
    version: args.version,
    publishedAt,
    books: result.catalog.books
  };
  const catalogPlain = Buffer.from(JSON.stringify(catalog), "utf8");
  if (catalogPlain.byteLength > 16 * 1024 * 1024)
    throw new Error("目录解压后超过 16 MiB 发布上限。");
  const catalogBytes = gzipSync(catalogPlain, { level: 9, mtime: 0 });
  if (catalogBytes.byteLength > MAX_CATALOG_BYTES)
    throw new Error("目录超过 8 MiB 发布上限。");
  const catalogSha256 = sha256(catalogBytes);
  const catalogKey = `${prefix}/catalogs/${releaseSeq}-${catalogSha256}.json.gz`;
  const catalogPath = join(stagingDir, `catalog-${releaseSeq}.json.gz`);
  await (
    await import("node:fs/promises")
  ).writeFile(catalogPath, catalogBytes, { mode: 0o600 });
  const objects = [
    ...result.objects,
    {
      key: catalogKey,
      path: catalogPath,
      sha256: catalogSha256,
      bytes: catalogBytes.byteLength
    }
  ];
  const manifest = {
    schemaVersion: 1,
    releaseSeq,
    version: args.version,
    publishedAt,
    catalogKey,
    catalogSha256,
    catalogUncompressedSha256: sha256(catalogPlain),
    catalogBytes: catalogBytes.byteLength,
    bookCount: catalog.books.length
  };
  return { manifest, catalog, objects, stats: result.stats };
}

export function orderPublishObjects(objects, prefix) {
  const groups = { blobs: [], indexes: [], catalogs: [] };
  for (const object of objects) {
    if (
      !object.key.startsWith(`${prefix}/`) ||
      object.key.startsWith("updates/")
    )
      throw new Error("待发布对象越出私有参考书库前缀。");
    if (object.key.includes("/blobs/ch/")) groups.blobs.push(object);
    else if (object.key.includes("/books/")) groups.indexes.push(object);
    else if (object.key.includes("/catalogs/")) groups.catalogs.push(object);
    else throw new Error(`未知私有参考书库对象类型：${object.key}`);
  }
  if (groups.catalogs.length !== 1)
    throw new Error("每次发布必须且只能包含一个不可变目录对象。");
  return [...groups.blobs, ...groups.indexes, ...groups.catalogs];
}

const RETRYABLE_CODES = new Set(["ECONNRESET", "ETIMEDOUT", "EAI_AGAIN"]);
function isRetryable(error) {
  const status = Number(error?.statusCode ?? error?.status ?? error?.httpCode);
  if ([400, 401, 403, 404, 409, 412].includes(status)) return false;
  return (
    RETRYABLE_CODES.has(String(error?.code ?? "").toUpperCase()) ||
    /socket hang up|timed? ?out|timeout/iu.test(String(error?.message ?? "")) ||
    status === 429 ||
    (status >= 500 && status <= 599)
  );
}

async function withRetry(operation) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isRetryable(error) || attempt >= 3) throw error;
      await new Promise((resolvePromise) =>
        setTimeout(resolvePromise, 100 * 2 ** attempt)
      );
    }
  }
}

async function mapConcurrent(items, concurrency, worker) {
  let cursor = 0;
  let firstError;
  const runners = Array.from(
    { length: Math.min(concurrency, items.length) },
    async () => {
      while (true) {
        if (firstError) return;
        const index = cursor++;
        if (index >= items.length) return;
        try {
          await worker(items[index], index);
        } catch (error) {
          firstError ??= error;
        }
      }
    }
  );
  await Promise.all(runners);
  if (firstError) throw firstError;
}

function logProgress(log, phase, group, completed, total, counts) {
  if (completed % 500 === 0 || completed === total)
    log(
      `[fusion-reference] ${phase} ${group}: ${completed}/${total}${counts ? ` (uploaded=${counts.uploaded}, skipped=${counts.skipped})` : ""}`
    );
}

export async function publishFusionReference(
  argv = process.argv.slice(2),
  dependencies = {}
) {
  const args = parseArgs(argv);
  const stagingDir = await mkdtemp(
    join(dependencies.tempRoot ?? tmpdir(), "maomao-fusion-reference-")
  );
  const log = dependencies.log ?? console.log;
  try {
    const sourceScenes =
      dependencies.sourceScenes ??
      JSON.parse(
        await readFile(
          join(root, "resources/creative-library/source-scenes.json"),
          "utf8"
        )
      );
    const runtime = dependencies.runtime ?? (await loadSourceRuntime());
    let config;
    let cos;
    let getObject;
    let headObject;
    let getObjectAcl;
    let putObject;
    let manifestKey;
    let claimKey;
    let releaseSeq = 1;
    let previousReleaseSeq = 0;
    if (!args.dryRun) {
      const loaded = await (dependencies.loadCosEnv ?? loadCosEnv)(root);
      if (loaded.source)
        log(
          `[fusion-reference] COS configuration loaded (${loaded.sourceKind}).`
        );
      config = dependencies.config ?? resolveReleaseConfig(process.env);
      const credentials = dependencies.credentials ?? process.env;
      const secretId = trim(credentials.secretId ?? credentials.COS_SECRET_ID);
      const secretKey = trim(
        credentials.secretKey ?? credentials.COS_SECRET_KEY
      );
      if (!secretId || !secretKey)
        throw new Error("缺少 COS_SECRET_ID / COS_SECRET_KEY。");
      if (dependencies.createCos) {
        cos = dependencies.createCos({ secretId, secretKey });
      } else {
        const { createRequire } = await import("node:module");
        const require = createRequire(import.meta.url);
        const COS = require("cos-nodejs-sdk-v5");
        cos = new COS({
          SecretId: secretId,
          SecretKey: secretKey,
          SecurityToken:
            trim(credentials.sessionToken ?? credentials.COS_SESSION_TOKEN) ||
            undefined,
          Timeout: 60_000
        });
      }
      const getBucketAcl = promisify(cos.getBucketAcl, cos);
      const getBucketPolicy = promisify(cos.getBucketPolicy, cos);
      getObject = promisify(cos.getObject, cos);
      headObject = promisify(cos.headObject, cos);
      getObjectAcl = promisify(cos.getObjectAcl, cos);
      putObject = promisify(cos.putObject, cos);
      const bucketParams = { Bucket: config.bucket, Region: config.region };
      const acl = await getBucketAcl(bucketParams);
      const policy = await getBucketPolicy(bucketParams).catch((error) => {
        if (
          [404, "404"].includes(error?.statusCode) ||
          error?.code === "NoSuchPolicy"
        )
          return undefined;
        throw new Error("无法核实 COS 桶策略，已停止发布。");
      });
      assertBucketPrivateForWrites(acl, policy?.Policy, config.bucket);
      manifestKey = `${prefixFromEnv()}/manifest.json`;
      claimKey = `${prefixFromEnv()}/releases/${releaseSeq}.claim.json`;
      const current = await readCurrentRelease(
        getObject,
        config.bucket,
        config.region,
        manifestKey
      );
      previousReleaseSeq = current?.releaseSeq ?? 0;
      releaseSeq = (current?.releaseSeq ?? 0) + 1;
    }
    const result = await buildLocalPackage({
      args,
      releaseSeq,
      sourceScenes,
      ...runtime,
      stagingDir
    });
    log(
      `[fusion-reference] ${JSON.stringify({ ...result.stats, releaseSeq, version: args.version, catalogSha256: result.manifest.catalogSha256, privatePrefix: prefixFromEnv(), dryRun: args.dryRun })}`
    );
    if (args.dryRun) return result;

    const params = { Bucket: config.bucket, Region: config.region };
    const concurrency = dependencies.concurrency ?? args.concurrency;
    if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 32)
      throw new Error("concurrency 必须是 1 到 32 的整数。");
    const publishObjects = orderPublishObjects(result.objects, prefixFromEnv());
    const groups = {
      blobs: publishObjects.filter((object) =>
        object.key.includes("/blobs/ch/")
      ),
      indexes: publishObjects.filter((object) =>
        object.key.includes("/books/")
      ),
      catalogs: publishObjects.filter((object) =>
        object.key.includes("/catalogs/")
      )
    };
    let uploaded = 0;
    let skipped = 0;
    const skippedObjects = [];
    for (const [name, objects] of Object.entries(groups)) {
      let completed = 0;
      await mapConcurrent(objects, concurrency, async (object) => {
        const exists = await withRetry(() =>
          headObject({ ...params, Key: object.key })
        ).catch((error) => {
          if (
            [404, "404", "NoSuchKey"].includes(error?.statusCode) ||
            error?.code === "NoSuchKey"
          )
            return null;
          throw error;
        });
        if (exists) {
          const acl = await withRetry(() =>
            getObjectAcl({ ...params, Key: object.key })
          );
          assertObjectAclPrivate(acl, object.key);
          skippedObjects.push(object);
          skipped += 1;
        }
        else {
          await withRetry(async () =>
            putObject({
              ...params,
              Key: object.key,
              Body: await readFile(object.path),
              ACL: "private",
              ContentType: "application/octet-stream"
            })
          );
          uploaded += 1;
        }
        completed += 1;
        logProgress(log, "upload", name, completed, objects.length, {
          uploaded,
          skipped
        });
      });
    }
    const allObjects = publishObjects;
    let verified = 0;
    await mapConcurrent(allObjects, concurrency, async (object) => {
      const remote = await responseBody(
        await withRetry(() => getObject({ ...params, Key: object.key }))
      );
      if (
        remote.byteLength !== object.bytes ||
        sha256(remote) !== object.sha256
      )
        throw new Error(`COS 回读校验失败：${object.key}`);
      verified += 1;
      logProgress(log, "verify", "objects", verified, allObjects.length);
    });
    const sampleBlob = result.objects.find((object) =>
      object.key.includes("/blobs/ch/")
    );
    const indexes = result.objects.filter((object) => object.key.includes("/books/"));
    const catalogObject = result.objects.find((object) => object.key.includes("/catalogs/"));
    const sampled = [...new Map(
      [catalogObject, ...indexes, sampleBlob, skippedObjects[0]]
        .filter(Boolean).map((object) => [object.key, object])
    ).values()];
    for (const object of sampled)
      await assertAnonymous403(
        keyUrl(config.bucket, config.region, object.key),
        dependencies.fetcher ?? fetch
      );

    const manifestBytes = Buffer.from(JSON.stringify(result.manifest), "utf8");
    const claim = {
      releaseSeq,
      version: result.manifest.version,
      catalogKey: result.manifest.catalogKey,
      catalogSha256: result.manifest.catalogSha256,
      claimToken: randomUUID(),
      claimedAt: new Date().toISOString()
    };
    try {
      await putObject({
        ...params,
        Key: claimKey,
        Body: Buffer.from(JSON.stringify(claim), "utf8"),
        ACL: "private",
        ContentType: "application/json; charset=utf-8",
        Headers: { "If-None-Match": "*" }
      });
    } catch (error) {
      const status = Number(error?.statusCode ?? error?.status ?? error?.httpCode);
      if (status === 412 || error?.code === "PreconditionFailed")
        throw new Error("检测到并发发布冲突：该 releaseSeq 已被其他进程认领，已中止。", { cause: error });
      throw error;
    }
    const latest = await readCurrentRelease(
      getObject,
      config.bucket,
      config.region,
      manifestKey
    );
    if ((latest?.releaseSeq ?? 0) !== previousReleaseSeq)
      throw new Error("检测到并发发布冲突：远端 releaseSeq 已变化，未切换 manifest。");
    await withRetry(() =>
      putObject({
        ...params,
        Key: manifestKey,
        Body: manifestBytes,
        ACL: "private",
        ContentType: "application/json; charset=utf-8",
        CacheControl: "no-cache, no-store, must-revalidate",
        ...(previousReleaseSeq === 0
          ? { Headers: { "If-None-Match": "*" } }
          : {})
      })
    );
    const manifestRead = await responseBody(
      await withRetry(() => getObject({ ...params, Key: manifestKey }))
    );
    if (sha256(manifestRead) !== sha256(manifestBytes))
      throw new Error("manifest 原子切换回读校验失败。");
    await assertAnonymous403(
      keyUrl(config.bucket, config.region, manifestKey),
      dependencies.fetcher ?? fetch
    );
    log("[fusion-reference] private release published and verified.");
    return result;
  } finally {
    await rm(stagingDir, { recursive: true, force: true });
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  publishFusionReference().catch((error) => {
    console.error(
      `[fusion-reference] ${error instanceof Error ? error.message : String(error)}`
    );
    process.exitCode = 1;
  });
}
