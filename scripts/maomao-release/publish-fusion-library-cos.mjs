import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import {
  loadCosEnv,
  normalizeUrl,
  resolveReleaseConfig
} from "./release-config.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);
const sourcePath = join(
  root,
  "resources/creative-library/official/catalog.json"
);
const catalogPrefix = "creative-library/official";
const MAX_BYTES = 256 * 1024;
const trim = (value) => String(value ?? "").trim();

const publicPrincipals = new Set(["*", "qcs::cam::anyone:anyone"]);
const writeActions = new Set([
  "*",
  "name/cos:*",
  "name/cos:putobject",
  "name/cos:putobjectacl",
  "name/cos:postobject",
  "name/cos:putobject*",
  "cos:*",
  "cos:putobject",
  "cos:putobjectacl",
  "cos:postobject"
]);

export function assertBucketPrivateForWrites(acl, policy, bucket) {
  if (!acl || acl.ACL !== "private")
    throw new Error(
      "COS bucket ACL must remain private; only catalog objects should be public-read"
    );
  const grants = JSON.stringify(acl.Grants ?? acl);
  if (/allusers|anyone/i.test(grants))
    throw new Error(
      "COS bucket ACL contains an anonymous grant; refusing publication"
    );
  const field = (value, name) => {
    if (!value || typeof value !== "object") return undefined;
    const key = Object.keys(value).find(
      (candidate) => candidate.toLowerCase() === name.toLowerCase()
    );
    return key === undefined ? undefined : value[key];
  };
  let parsedPolicy = policy;
  if (typeof parsedPolicy === "string" && parsedPolicy.trim()) {
    try {
      parsedPolicy = JSON.parse(parsedPolicy);
    } catch {
      throw new Error("COS bucket policy is not valid JSON; refusing publication");
    }
  }
  const rawStatements = field(parsedPolicy, "Statement");
  if (
    policy != null &&
    !(typeof policy === "string" && !policy.trim()) &&
    !Array.isArray(rawStatements) &&
    (!rawStatements || typeof rawStatements !== "object")
  )
    throw new Error("COS bucket policy has an unknown format; refusing publication");
  const statements = Array.isArray(rawStatements)
    ? rawStatements
    : rawStatements
      ? [rawStatements]
      : [];
  for (const statement of statements) {
    if (String(field(statement, "Effect")).toLowerCase() !== "allow") continue;
    const principals = field(statement, "Principal");
    const principalList = Array.isArray(principals)
      ? principals
      : principals && typeof principals === "object"
        ? Object.values(principals).flat()
        : [principals];
    if (
      !principalList.some((principal) =>
        publicPrincipals.has(String(principal).toLowerCase())
      )
    )
      continue;
    const action = field(statement, "Action");
    const actions = Array.isArray(action) ? action : [action];
    const grantsWrite = actions.some((action) => {
      const normalized = String(action).toLowerCase();
      return (
        writeActions.has(normalized) ||
        normalized.endsWith(":putobject*") ||
        normalized.endsWith(":*")
      );
    });
    const grantsRead = actions.some((action) => {
      const normalized = String(action).toLowerCase();
      return (
        normalized === "*" ||
        normalized.endsWith(":*") ||
        normalized.endsWith(":getobject") ||
        normalized.endsWith(":getobject*") ||
        normalized.endsWith(":getbucket") ||
        normalized.endsWith(":getbucket*") ||
        normalized.endsWith(":listbucket") ||
        normalized.endsWith(":listbucket*") ||
        normalized.endsWith(":listobjects")
      );
    });
    if (!grantsWrite && !grantsRead) continue;
    const resource = field(statement, "Resource");
    const resources = Array.isArray(resource) ? resource : [resource];
    for (const resource of resources) {
      const value = String(resource ?? "");
      const targetsBucket = !value || value === "*" || value.includes(bucket);
      if (!targetsBucket) continue;
      if (grantsWrite)
        throw new Error(
          "COS bucket policy grants anonymous write access; refusing publication"
        );
      const objectPath = value.split(bucket).slice(1).join(bucket);
      const limitedToExistingPublicFeed =
        objectPath.startsWith("/updates/maomaoxiezuo/") ||
        objectPath.startsWith("/updates/maomaoxiezuo-");
      if (!limitedToExistingPublicFeed)
        throw new Error(
          "COS bucket policy exposes objects or listings beyond the existing public update-feed prefix; refusing publication"
        );
    }
  }
}

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const promisify = (fn, thisArg) => (params) =>
  new Promise((resolvePromise, reject) =>
    fn.call(thisArg, params, (error, data) =>
      error ? reject(error) : resolvePromise(data)
    )
  );

function validateLocale(value, where) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error(`${where} must be an object`);
  for (const [field, limit] of Object.entries({
    title: 120,
    rule: 800,
    genres: 160,
    craft: 1000,
    example: 1000
  })) {
    if (
      typeof value[field] !== "string" ||
      !value[field].trim() ||
      value[field].trim().length > limit
    )
      throw new Error(`${where}.${field} must be 1-${limit} characters`);
  }
}

export function compareCatalogVersions(left, right) {
  const parse = (value) => {
    const match = String(value).match(
      /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/
    );
    if (!match) throw new Error(`invalid catalog version: ${value}`);
    return {
      core: match.slice(1, 4).map(Number),
      prerelease: match[4]?.split(".")
    };
  };
  const a = parse(left);
  const b = parse(right);
  for (let index = 0; index < 3; index += 1) {
    if (a.core[index] !== b.core[index]) return a.core[index] - b.core[index];
  }
  if (!a.prerelease && !b.prerelease) return 0;
  if (!a.prerelease) return 1;
  if (!b.prerelease) return -1;
  for (
    let index = 0;
    index < Math.max(a.prerelease.length, b.prerelease.length);
    index += 1
  ) {
    if (a.prerelease[index] === undefined) return -1;
    if (b.prerelease[index] === undefined) return 1;
    const leftPart = a.prerelease[index];
    const rightPart = b.prerelease[index];
    if (leftPart === rightPart) continue;
    const leftNumeric = /^\d+$/.test(leftPart);
    const rightNumeric = /^\d+$/.test(rightPart);
    if (leftNumeric && rightNumeric)
      return Number(leftPart) - Number(rightPart);
    if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1;
    return leftPart.localeCompare(rightPart);
  }
  return 0;
}

export function assertCatalogAdvance(current, candidate) {
  if (!current) return;
  const order = compareCatalogVersions(candidate.version, current.version);
  if (order < 0)
    throw new Error(
      `refusing to move the official catalog backwards from ${current.version} to ${candidate.version}`
    );
  if (order === 0 && candidate.sha256 !== current.sha256)
    throw new Error(
      `catalog version ${candidate.version} is already published with different content; increment its version`
    );
}

export function validateCatalog(catalog) {
  if (!catalog || typeof catalog !== "object" || Array.isArray(catalog))
    throw new Error("catalog must be an object");
  if (
    catalog.schemaVersion !== 1 ||
    typeof catalog.version !== "string" ||
    !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(catalog.version)
  )
    throw new Error("catalog schemaVersion or version is invalid");
  if (
    !Array.isArray(catalog.cards) ||
    !catalog.cards.length ||
    catalog.cards.length > 200
  )
    throw new Error("catalog cards must contain 1-200 entries");
  const ids = new Set();
  for (const [index, card] of catalog.cards.entries()) {
    if (
      !card ||
      typeof card.id !== "string" ||
      !/^[a-z0-9][a-z0-9-]{0,79}$/.test(card.id) ||
      ids.has(card.id)
    )
      throw new Error(`cards[${index}].id is invalid or duplicated`);
    ids.add(card.id);
    validateLocale(card.zh, `cards[${index}].zh`);
    validateLocale(card.en, `cards[${index}].en`);
  }
  if (!Array.isArray(catalog.pairs) || catalog.pairs.length > 500)
    throw new Error("catalog pairs must contain 0-500 entries");
  for (const [index, pair] of catalog.pairs.entries()) {
    if (
      !pair ||
      !Array.isArray(pair.ids) ||
      pair.ids.length !== 2 ||
      pair.ids[0] === pair.ids[1] ||
      pair.ids.some((id) => !ids.has(id)) ||
      [pair.zh, pair.en].some(
        (text) =>
          typeof text !== "string" || !text.trim() || text.trim().length > 1200
      )
    )
      throw new Error(`pairs[${index}] is invalid`);
  }
  return catalog;
}

let projection;
export async function readyPublication(input) {
  try {
    const { runnerImport } = await import("vite");
    projection ??= runnerImport(
      join(root, "apps/desktop/src/main/fusion-projection.ts"),
      { configFile: false, envDir: false }
    );
    const { module } = await projection;
    const catalog = module.rebuildReady(input);
    // A private model response must never become free text on COS. Only
    // anonymous plans already present in this distribution may ride the feed.
    if (input.stories) {
      const bundled = JSON.parse(
        await readFile(
          join(root, "resources/creative-library/ready.json"),
          "utf8"
        )
      );
      if (!isDeepStrictEqual(input.stories, bundled.stories)) throw new Error();
      catalog.stories = bundled.stories;
    }
    if (!isDeepStrictEqual(input, catalog)) throw new Error();
    const bytes = Buffer.from(JSON.stringify(catalog));
    if (bytes.length > MAX_BYTES) throw new Error();
    return { catalog, bytes };
  } catch {
    throw new Error(
      "Invalid automatic catalog: only generated, anonymous writing patterns may be published."
    );
  }
}
export function publicationObjects(
  catalog,
  catalogBytes,
  cosPrefix,
  ready = false
) {
  const prefix = ready
    ? `${catalogPrefix}/ready`
    : Array.isArray(catalog.cases)
      ? `${catalogPrefix}/cases`
      : catalogPrefix;
  const folder = [cosPrefix.replace(/^\/+|\/+$/g, ""), prefix]
    .filter(Boolean)
    .join("/");
  const versionKey = `${folder}/${catalog.version}/catalog.json`;
  const manifestKey = `${folder}/manifest.json`;
  const manifestBytes = Buffer.from(
    `${JSON.stringify({ schemaVersion: 1, version: catalog.version, sha256: sha256(catalogBytes) }, null, 2)}\n`
  );
  return {
    versionKey,
    manifestKey,
    versionUrl: normalizeUrl(
      `https://baobaomiao-1393578722.cos.ap-guangzhou.myqcloud.com/${cosPrefix}`,
      `${prefix}/${catalog.version}/catalog.json`
    ),
    manifestUrl: normalizeUrl(
      `https://baobaomiao-1393578722.cos.ap-guangzhou.myqcloud.com/${cosPrefix}`,
      `${prefix}/manifest.json`
    ),
    manifestBytes
  };
}

function parseArgs(argv) {
  const args = { dryRun: false, help: false };
  for (const arg of argv) {
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg.startsWith("--cases=") && arg.length > 8)
      args.cases = arg.slice(8);
    else if (arg.startsWith("--ready=") && arg.length > 8)
      args.ready = arg.slice(8);
    else if (arg === "--publish-ready") args.publishReady = true;
    else if (arg === "--publish-cases") args.publishCases = true;
    else if (arg === "--help" || arg === "-h") args.help = true;
    else throw new Error(`unknown argument: ${arg}`);
  }
  if (args.publishReady && !args.ready)
    throw new Error("Supply --ready=file.ready.json");
  if (args.ready && (args.cases || args.publishCases))
    throw new Error("Separate catalog channels required");
  if (args.ready && !args.publishReady) args.dryRun = true;
  if (args.publishCases && !args.cases)
    throw new Error("Supply a reviewed --cases=private.json file.");
  if (args.cases && !args.publishCases) args.dryRun = true;
  return args;
}

async function loadSdk() {
  try {
    return require("cos-nodejs-sdk-v5");
  } catch {
    throw new Error(
      "cos-nodejs-sdk-v5 is unavailable; install the locked workspace dependency."
    );
  }
}

async function verify(url, expectedBytes) {
  const response = await fetch(`${url}?verify=${Date.now()}`, {
    cache: "no-store"
  });
  if (!response.ok)
    throw new Error(`public verification failed (${response.status}): ${url}`);
  const actual = Buffer.from(await response.arrayBuffer());
  if (!actual.equals(expectedBytes))
    throw new Error(`public object differs from uploaded bytes: ${url}`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(
      "Usage: pnpm fusion-library:publish [--dry-run] [--cases=private.json [--publish-cases] | --ready=file.ready.json [--publish-ready]]"
    );
    return;
  }
  let ready;
  if (args.ready) {
    const bytes = await readFile(args.ready);
    if (bytes.byteLength > MAX_BYTES)
      throw new Error("Automatic catalog exceeds 256 KiB");
    let data;
    try {
      data = JSON.parse(bytes.toString("utf8"));
    } catch {
      throw new Error("Invalid automatic catalog JSON");
    }
    ready = await readyPublication(data);
  }
  const reviewed =
    ready ??
    (args.cases
      ? await (
          await import("./prepare-fusion-cases.mjs")
        ).reviewCases(args.cases)
      : null);
  const catalogBytes = reviewed?.bytes ?? (await readFile(sourcePath));
  if (catalogBytes.byteLength > MAX_BYTES)
    throw new Error("catalog source exceeds 256 KiB");
  const catalog =
    reviewed?.catalog ??
    validateCatalog(JSON.parse(catalogBytes.toString("utf8")));
  if (!reviewed && "cases" in catalog)
    throw new Error("Editorial cases need a separate review file");
  if (reviewed && args.dryRun) {
    const objects = publicationObjects(
      catalog,
      catalogBytes,
      "updates/maomaoxiezuo",
      !!ready
    );
    if (ready) {
      console.log(
        `[fusion-ready] dry run: ${catalog.cards.length} cards; ${catalog.pairs.length} pairs; ${catalog.stories?.length ?? 0} stories; ${objects.versionKey}; ${objects.manifestKey}`
      );
      return;
    }
    console.log(
      `[fusion-cases] dry run: ${catalog.cases.length} cases; ${objects.versionKey}; ${objects.manifestKey}; sha256 ${sha256(catalogBytes)}`
    );
    return;
  }
  const envResult = await loadCosEnv(root);
  if (envResult.source)
    console.log(
      `[fusion-library] COS configuration loaded (${envResult.sourceKind}).`
    );
  const config = resolveReleaseConfig(process.env);
  if (
    config.cosPrefix !== "updates/maomaoxiezuo" ||
    config.publicBaseUrl !==
      "https://baobaomiao-1393578722.cos.ap-guangzhou.myqcloud.com/updates/maomaoxiezuo"
  )
    throw new Error(
      "official catalog publishing is pinned to the configured Maomao update COS path; review the client URL before changing it"
    );
  const objects = publicationObjects(
    catalog,
    catalogBytes,
    config.cosPrefix,
    !!ready
  );
  if (args.dryRun) {
    console.log(`[fusion-library] version ${catalog.version}`);
    console.log(
      `[fusion-library] immutable public-read object: ${objects.versionKey}`
    );
    console.log(
      `[fusion-library] stable public-read manifest: ${objects.manifestKey}`
    );
    console.log(`[fusion-library] catalog sha256: ${sha256(catalogBytes)}`);
    return;
  }
  const secretId = trim(process.env.COS_SECRET_ID);
  const secretKey = trim(process.env.COS_SECRET_KEY);
  if (!secretId || !secretKey)
    throw new Error("missing COS env: COS_SECRET_ID / COS_SECRET_KEY");

  const COS = await loadSdk();
  const cos = new COS({
    SecretId: secretId,
    SecretKey: secretKey,
    SecurityToken: trim(process.env.COS_SESSION_TOKEN) || undefined,
    Timeout: 60_000
  });
  const headObject = promisify(cos.headObject, cos);
  const getObject = promisify(cos.getObject, cos);
  const getBucketAcl = promisify(cos.getBucketAcl, cos);
  const getBucketPolicy = promisify(cos.getBucketPolicy, cos);
  const putObject = promisify(cos.putObject, cos);
  const bucketParams = { Bucket: config.bucket, Region: config.region };
  const bucketAcl = await getBucketAcl(bucketParams);
  const bucketPolicy = await getBucketPolicy(bucketParams).catch((error) => {
    if (
      error?.statusCode === 404 ||
      error?.code === "404" ||
      error?.error?.Code === "NoSuchPolicy"
    )
      return undefined;
    throw new Error(
      "Unable to verify the COS bucket policy; refusing publication."
    );
  });
  assertBucketPrivateForWrites(bucketAcl, bucketPolicy?.Policy, config.bucket);
  let currentManifest;
  try {
    const currentObject = await getObject({
      Bucket: config.bucket,
      Region: config.region,
      Key: objects.manifestKey
    });
    const body = Buffer.isBuffer(currentObject.Body)
      ? currentObject.Body
      : Buffer.from(currentObject.Body ?? "");
    currentManifest = JSON.parse(body.toString("utf8"));
    if (
      currentManifest?.schemaVersion !== 1 ||
      typeof currentManifest.version !== "string" ||
      !/^[a-f0-9]{64}$/.test(currentManifest.sha256)
    )
      throw new Error("existing official catalog manifest is invalid");
  } catch (error) {
    const missing =
      error?.statusCode === 404 ||
      error?.code === "NoSuchKey" ||
      error?.error?.Code === "NoSuchKey";
    if (!missing) throw error;
  }
  assertCatalogAdvance(currentManifest, {
    version: catalog.version,
    sha256: sha256(catalogBytes)
  });
  const headParams = {
    Bucket: config.bucket,
    Region: config.region,
    Key: objects.versionKey
  };
  const existing = await headObject(headParams).catch((error) => {
    if (
      [404, "NoSuchKey", "NotFound"].includes(error?.statusCode) ||
      error?.code === "NoSuchKey"
    )
      return undefined;
    throw error;
  });
  if (existing) {
    const remoteCatalogObject = await getObject(headParams);
    const remoteCatalogBytes = Buffer.isBuffer(remoteCatalogObject.Body)
      ? remoteCatalogObject.Body
      : Buffer.from(remoteCatalogObject.Body ?? "");
    if (
      remoteCatalogBytes.byteLength !== catalogBytes.byteLength ||
      sha256(remoteCatalogBytes) !== sha256(catalogBytes)
    )
      throw new Error(
        "this catalog version already exists with different bytes; increment its version before publishing"
      );
  } else {
    await putObject({
      Bucket: config.bucket,
      Region: config.region,
      Key: objects.versionKey,
      Body: catalogBytes,
      IfNoneMatch: "*",
      ACL: "public-read",
      ContentType: "application/json; charset=utf-8",
      CacheControl: "public, max-age=31536000, immutable"
    });
  }
  await verify(objects.versionUrl, catalogBytes);
  await putObject({
    Bucket: config.bucket,
    Region: config.region,
    Key: objects.manifestKey,
    Body: objects.manifestBytes,
    ACL: "public-read",
    ContentType: "application/json; charset=utf-8",
    CacheControl: "no-cache, no-store, must-revalidate"
  });
  await verify(objects.manifestUrl, objects.manifestBytes);
  console.log(
    `[fusion-library] published v${catalog.version} and verified both public objects.`
  );
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main().catch((error) => {
    console.error(
      `[fusion-library] ${error instanceof Error ? error.message : String(error)}`
    );
    process.exitCode = 1;
  });
}
