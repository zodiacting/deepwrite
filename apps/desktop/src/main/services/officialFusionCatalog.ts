import {
  OFFICIAL_FUSION_CATALOG_BASE_URL,
  OFFICIAL_FUSION_READY_BASE_URL,
  OFFICIAL_FUSION_CASES_BASE_URL,
  FusionCaseCatalogSchema,
  OFFICIAL_FUSION_CATALOG_MAX_BYTES,
  OfficialFusionCatalogManifestSchema,
  OfficialFusionCatalogSchema,
  type OfficialFusionCatalog
} from "@maomaoxiezuo/contracts";

export type OfficialCatalogFetch = (
  url: string,
  init: RequestInit
) => Promise<Response>;

async function readLimited(response: Response): Promise<Uint8Array> {
  const declaredLength = Number(response.headers.get("content-length") || 0);
  if (declaredLength > OFFICIAL_FUSION_CATALOG_MAX_BYTES)
    throw new Error("官方创意库文件超过安全读取上限。");
  if (!response.body) throw new Error("官方创意库响应为空。");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > OFFICIAL_FUSION_CATALOG_MAX_BYTES) {
      await reader.cancel();
      throw new Error("官方创意库文件超过安全读取上限。");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function fetchJsonBytes(
  fetcher: OfficialCatalogFetch,
  url: string
): Promise<Uint8Array> {
  const response = await fetcher(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
    headers: { Accept: "application/json" }
  });
  if (!response.ok)
    throw new Error(`官方创意库请求失败（HTTP ${response.status}）。`);
  return readLimited(response);
}

function parseJson(bytes: Uint8Array): unknown {
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const stableBytes = new Uint8Array(bytes.byteLength);
  stableBytes.set(bytes);
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    stableBytes.buffer
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

/** Fetches only the pinned public COS manifest and its versioned catalog object. */
async function fetchVersioned<T extends { version: string }>(
  fetcher: OfficialCatalogFetch,
  base: string,
  schema: { parse(value: unknown): T }
): Promise<T> {
  const manifest = OfficialFusionCatalogManifestSchema.parse(
    parseJson(await fetchJsonBytes(fetcher, `${base}/manifest.json`))
  );
  const catalogUrl = `${base}/${manifest.version}/catalog.json`;
  const bytes = await fetchJsonBytes(fetcher, catalogUrl);
  if ((await sha256Hex(bytes)) !== manifest.sha256)
    throw new Error("官方创意库完整性校验失败。");
  const catalog = schema.parse(parseJson(bytes));
  if (catalog.version !== manifest.version)
    throw new Error("官方创意库版本与发布清单不一致。");
  return catalog;
}

export function getOfficialFusionCatalog(
  fetcher: OfficialCatalogFetch = (url, init) => fetch(url, init),
  channel?: unknown
): Promise<OfficialFusionCatalog> {
  if (channel !== undefined && channel !== "ready")
    throw new Error("Invalid catalog channel");
  return fetchVersioned(
    fetcher,
    channel === "ready"
      ? OFFICIAL_FUSION_READY_BASE_URL
      : OFFICIAL_FUSION_CATALOG_BASE_URL,
    OfficialFusionCatalogSchema
  );
}
export function getOfficialFusionCases(
  fetcher: OfficialCatalogFetch = (url, init) => fetch(url, init)
) {
  return fetchVersioned(
    fetcher,
    OFFICIAL_FUSION_CASES_BASE_URL,
    FusionCaseCatalogSchema
  );
}
