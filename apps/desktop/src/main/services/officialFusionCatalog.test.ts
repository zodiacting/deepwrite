import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  OFFICIAL_FUSION_CATALOG_BASE_URL,
  OFFICIAL_FUSION_CATALOG_MANIFEST_URL
} from "@maomaoxiezuo/contracts";
import {
  getOfficialFusionCases,
  getOfficialFusionCatalog
} from "./officialFusionCatalog";

const catalog = {
  schemaVersion: 1 as const,
  version: "1.2.3",
  cards: [
    {
      id: "clock-debt",
      zh: {
        title: "借来的钟",
        rule: "规则",
        genres: "奇幻",
        craft: "写法",
        example: "例子"
      },
      en: {
        title: "Borrowed clock",
        rule: "Rule",
        genres: "Fantasy",
        craft: "Craft",
        example: "Example"
      }
    }
  ],
  pairs: []
};
const catalogBytes = new TextEncoder().encode(JSON.stringify(catalog));
const sha256 = createHash("sha256").update(catalogBytes).digest("hex");
function response(value: string | Uint8Array, status = 200) {
  const bytes =
    typeof value === "string" ? Buffer.from(value) : Buffer.from(value);
  return new Response(bytes as unknown as BodyInit, {
    status,
    headers: { "content-length": String(bytes.byteLength) }
  });
}
function fetcherFor(
  remoteCatalog = catalogBytes,
  manifestText = JSON.stringify({ schemaVersion: 1, version: "1.2.3", sha256 })
) {
  return vi.fn(async (url: string, _init: RequestInit) =>
    url === OFFICIAL_FUSION_CATALOG_MANIFEST_URL
      ? response(manifestText)
      : response(remoteCatalog)
  );
}

describe("getOfficialFusionCatalog", () => {
  it("loads a versioned catalog after validating the stable manifest and content hash", async () => {
    const fetcher = fetcherFor();
    await expect(getOfficialFusionCatalog(fetcher)).resolves.toEqual(catalog);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[1]![0]).toBe(
      `${OFFICIAL_FUSION_CATALOG_BASE_URL}/1.2.3/catalog.json`
    );
    expect(fetcher.mock.calls[0]![1].cache).toBe("no-store");
    expect(fetcher.mock.calls[0]![1].redirect).toBe("error");
  });

  it("rejects a hash mismatch before accepting the catalog", async () => {
    const fetcher = fetcherFor(
      new TextEncoder().encode(JSON.stringify(catalog) + " ")
    );
    await expect(getOfficialFusionCatalog(fetcher)).rejects.toThrow(
      "完整性校验失败"
    );
  });

  it("rejects a version mismatch and malformed catalog", async () => {
    const mismatch = JSON.stringify({ ...catalog, version: "9.9.9" });
    const mismatchBytes = new TextEncoder().encode(mismatch);
    const mismatchHash = createHash("sha256")
      .update(mismatchBytes)
      .digest("hex");
    const fetcher = fetcherFor(
      mismatchBytes,
      JSON.stringify({
        schemaVersion: 1,
        version: "1.2.3",
        sha256: mismatchHash
      })
    );
    await expect(getOfficialFusionCatalog(fetcher)).rejects.toThrow(
      "版本与发布清单不一致"
    );

    const malformed = new TextEncoder().encode(
      JSON.stringify({ ...catalog, cards: [] })
    );
    const malformedHash = createHash("sha256").update(malformed).digest("hex");
    await expect(
      getOfficialFusionCatalog(
        fetcherFor(
          malformed,
          JSON.stringify({
            schemaVersion: 1,
            version: "1.2.3",
            sha256: malformedHash
          })
        )
      )
    ).rejects.toThrow();
  });

  it("rejects overlarge objects and failed HTTP responses", async () => {
    const oversized = new Uint8Array(256 * 1024 + 1);
    await expect(
      getOfficialFusionCatalog(fetcherFor(oversized))
    ).rejects.toThrow("安全读取上限");
    await expect(
      getOfficialFusionCatalog(async () => response("", 503))
    ).rejects.toThrow("HTTP 503");
  });
});

describe("getOfficialFusionCases", () => {
  const cases = { schemaVersion: 1, version: "1.2.3", cases: [] };
  function remote(value: unknown, corrupt = false) {
    const data = JSON.stringify(value);
    const manifest = JSON.stringify({
      schemaVersion: 1,
      version: "1.2.3",
      sha256: createHash("sha256").update(data).digest("hex")
    });
    return vi.fn(async (url: string, _init: RequestInit) =>
      response(
        url.endsWith("/manifest.json") ? manifest : data + (corrupt ? " " : "")
      )
    );
  }
  it("pins the case feed separately from inspiration cards, with no user parameters", async () => {
    const fetcher = remote(cases);
    await expect(getOfficialFusionCases(fetcher)).resolves.toEqual(cases);
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      `${OFFICIAL_FUSION_CATALOG_BASE_URL}/cases/manifest.json`,
      `${OFFICIAL_FUSION_CATALOG_BASE_URL}/cases/1.2.3/catalog.json`
    ]);
    for (const [, options] of fetcher.mock.calls) {
      expect(options).toMatchObject({ redirect: "error", cache: "no-store" });
      expect(options.body).toBeUndefined();
    }
  });
  it("rejects altered, misversioned, private and old-format objects", async () => {
    await expect(getOfficialFusionCases(remote(cases, true))).rejects.toThrow(
      "完整性校验失败"
    );
    await expect(
      getOfficialFusionCases(remote({ ...cases, version: "1.2.4" }))
    ).rejects.toThrow("版本与发布清单不一致");
    for (const value of [catalog, { ...cases, reviewer: "private" }])
      await expect(getOfficialFusionCases(remote(value))).rejects.toThrow();
  });
});

it("keeps automatic material in a separate pinned versioned feed", async () => {
  const fetcher = vi.fn(async (url: string) =>
    url.endsWith("/manifest.json")
      ? response(
          JSON.stringify({ schemaVersion: 1, version: catalog.version, sha256 })
        )
      : response(catalogBytes)
  );
  expect(await getOfficialFusionCatalog(fetcher, "ready")).toEqual(catalog);
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
    `${OFFICIAL_FUSION_CATALOG_BASE_URL}/ready/manifest.json`,
    `${OFFICIAL_FUSION_CATALOG_BASE_URL}/ready/1.2.3/catalog.json`
  ]);
  expect(() => getOfficialFusionCatalog(fetcher, "../other")).toThrow();
  expect(fetcher).toHaveBeenCalledTimes(2);
});
