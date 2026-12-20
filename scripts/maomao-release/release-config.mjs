import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

export const DEFAULT_COS_BUCKET = "baobaomiao-1393578722";
export const DEFAULT_COS_REGION = "ap-guangzhou";
export const DEFAULT_COS_PREFIX = "updates/maomaoxiezuo";
export const DEFAULT_KEEP_RELEASES = 5;

// The desktop checks update.json before it reads the generic updater feed.
const manifestOrder = ["releases.json", "latest.yml", "update.json"];
export function compareFeedUploads(left, right) {
  return (
    manifestOrder.indexOf(left.relativePath) -
    manifestOrder.indexOf(right.relativePath)
  );
}

const trim = (value) => String(value ?? "").trim();

export const normalizeUrl = (base, suffix = "") => {
  const left = trim(base).replace(/\/+$/, "");
  const right = trim(suffix).replace(/^\/+/, "");
  return right ? (left ? `${left}/${right}` : right) : left;
};

export const parsePositiveInt = (value, fallback = DEFAULT_KEEP_RELEASES) => {
  const number = Number.parseInt(trim(value), 10);
  return Number.isFinite(number) && number > 0 ? number : fallback;
};

export function resolveReleaseConfig(env = process.env) {
  const bucket = trim(env.COS_BUCKET) || DEFAULT_COS_BUCKET;
  const region = trim(env.COS_REGION) || DEFAULT_COS_REGION;
  const cosPrefix = trim(
    env.MAOMAO_UPDATE_COS_PREFIX ||
      env.MAOMAO_UPDATE_BASE_PREFIX ||
      DEFAULT_COS_PREFIX
  ).replace(/^\/+|\/+$/g, "");
  const publicBaseUrl = trim(
    env.MAOMAO_UPDATE_COS_PUBLIC_BASE_URL ||
      env.MAOMAO_UPDATE_BASE_URL ||
      `https://${bucket}.cos.${region}.myqcloud.com/${cosPrefix}`
  ).replace(/\/+$/, "");

  return {
    bucket,
    region,
    cosPrefix,
    publicBaseUrl,
    latestYmlUrl: normalizeUrl(publicBaseUrl, "latest.yml"),
    manifestUrl: normalizeUrl(publicBaseUrl, "update.json"),
    releasesUrl: normalizeUrl(publicBaseUrl, "releases.json"),
    keepReleases: parsePositiveInt(
      env.MAOMAO_UPDATE_KEEP_RELEASES || env.BAOBAOMIAO_KEEP_INSTALLERS
    )
  };
}

export function hasCosCredentials(env = process.env) {
  return Boolean(trim(env.COS_SECRET_ID) && trim(env.COS_SECRET_KEY));
}

export async function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return false;
  const content = await readFile(filePath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const current = line.trim();
    if (!current || current.startsWith("#")) continue;
    const match = current.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match || process.env[match[1]] !== undefined) continue;
    let value = match[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[match[1]] = value;
  }
  return true;
}

export async function loadCosEnv(projectRoot) {
  if (hasCosCredentials())
    return { loaded: false, source: "shell", sourceKind: "shell" };
  const root = resolve(projectRoot);
  const candidates = [
    join(root, ".env"),
    join(root, ".env.local"),
    "/Users/pangda/Documents/claude/maomaodongman/baobaodongman/MAOMAO/.env",
    "/Users/pangda/Documents/claude/maomaodongman/baobaodongman/.env",
    "/Users/pangda/Documents/claude/maomaodongman/baobaodongman/MAOMAO/.env.local",
    "/Users/pangda/Documents/claude/maomaodongman/baobaodongman/.env.local"
  ];
  for (const filePath of candidates) {
    if (!(await loadEnvFile(filePath))) continue;
    if (hasCosCredentials()) {
      const source = resolve(filePath);
      return {
        loaded: true,
        source: filePath,
        sourceKind: source.startsWith(`${root}/`)
          ? "project-env"
          : "external-env"
      };
    }
  }
  return { loaded: false, source: "", sourceKind: "" };
}
