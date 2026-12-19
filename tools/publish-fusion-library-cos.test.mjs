import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import catalog from "../resources/creative-library/official/catalog.json" with { type: "json" };
import {
  assertBucketPrivateForWrites,
  assertCatalogAdvance,
  compareCatalogVersions,
  publicationObjects,
  validateCatalog
} from "../scripts/maomao-release/publish-fusion-library-cos.mjs";

it("validates the original catalog and builds a stable manifest over an immutable versioned key", () => {
  expect(validateCatalog(catalog)).toBe(catalog);
  const bytes = Buffer.from(JSON.stringify(catalog));
  const publication = publicationObjects(
    catalog,
    bytes,
    "updates/maomaoxiezuo"
  );
  expect(publication.versionKey).toBe(
    "updates/maomaoxiezuo/creative-library/official/1.0.0/catalog.json"
  );
  expect(publication.manifestKey).toBe(
    "updates/maomaoxiezuo/creative-library/official/manifest.json"
  );
  expect(JSON.parse(publication.manifestBytes.toString("utf8"))).toEqual({
    schemaVersion: 1,
    version: "1.0.0",
    sha256: createHash("sha256").update(bytes).digest("hex")
  });
});

it("rejects duplicate or invalid references before publication", () => {
  expect(() =>
    validateCatalog({
      ...catalog,
      cards: [...catalog.cards, catalog.cards[0]]
    })
  ).toThrow("duplicated");
  expect(() =>
    validateCatalog({
      ...catalog,
      pairs: [{ ids: ["advance", "unknown"], zh: "组合", en: "Pair" }]
    })
  ).toThrow("pairs[0]");
  expect(() => validateCatalog({ ...catalog, version: "../latest" })).toThrow(
    "version is invalid"
  );
});

it("requires a private bucket ACL and rejects public-write grants or policies", () => {
  expect(() =>
    assertBucketPrivateForWrites(
      { ACL: "private", Grants: [] },
      undefined,
      "maomao-1"
    )
  ).not.toThrow();
  expect(() =>
    assertBucketPrivateForWrites(
      { ACL: "public-read", Grants: [] },
      undefined,
      "maomao-1"
    )
  ).toThrow("must remain private");
  expect(() =>
    assertBucketPrivateForWrites(
      { ACL: "private", Grants: [{ Grantee: "AllUsers", Permission: "READ" }] },
      undefined,
      "maomao-1"
    )
  ).toThrow("anonymous grant");
  expect(() =>
    assertBucketPrivateForWrites(
      { ACL: "private", Grants: [] },
      {
        Statement: [
          {
            Effect: "Allow",
            Principal: "*",
            Action: "name/cos:PutObject",
            Resource: "qcs::cos:ap-guangzhou:uid/1:maomao-1/*"
          }
        ]
      },
      "maomao-1"
    )
  ).toThrow("anonymous write");
  expect(() =>
    assertBucketPrivateForWrites(
      { ACL: "private", Grants: [] },
      {
        Statement: [
          {
            Effect: "Allow",
            Principal: "*",
            Action: "name/cos:GetObject",
            Resource: "qcs::cos:ap-guangzhou:uid/1:maomao-1/*"
          }
        ]
      },
      "maomao-1"
    )
  ).toThrow("exposes objects");
  expect(() =>
    assertBucketPrivateForWrites(
      { ACL: "private", Grants: [] },
      {
        Statement: [
          {
            Effect: "Allow",
            Principal: "*",
            Action: "name/cos:GetObject",
            Resource:
              "qcs::cos:ap-guangzhou:uid/1:maomao-1/updates/maomaoxiezuo/*"
          }
        ]
      },
      "maomao-1"
    )
  ).not.toThrow();
});

it("only advances the stable catalog manifest and requires a new version for changed bytes", () => {
  expect(compareCatalogVersions("1.10.0", "1.9.9")).toBeGreaterThan(0);
  expect(compareCatalogVersions("1.2.0", "1.2.0-beta.1")).toBeGreaterThan(0);
  expect(() =>
    assertCatalogAdvance(
      { version: "1.2.0", sha256: "a".repeat(64) },
      {
        version: "1.1.9",
        sha256: "b".repeat(64)
      }
    )
  ).toThrow("refusing to move");
  expect(() =>
    assertCatalogAdvance(
      { version: "1.2.0", sha256: "a".repeat(64) },
      {
        version: "1.2.0",
        sha256: "b".repeat(64)
      }
    )
  ).toThrow("increment its version");
  expect(() =>
    assertCatalogAdvance(
      { version: "1.2.0", sha256: "a".repeat(64) },
      {
        version: "1.2.1",
        sha256: "b".repeat(64)
      }
    )
  ).not.toThrow();
});

it("isolates generated material from the original examples and attributed quotations", () => {
  const objects = publicationObjects(
    catalog,
    Buffer.from(JSON.stringify(catalog)),
    "updates/maomaoxiezuo",
    true
  );
  expect(objects.versionKey).toBe(
    "updates/maomaoxiezuo/creative-library/official/ready/1.0.0/catalog.json"
  );
  expect(objects.manifestKey).toMatch(/\/ready\/manifest\.json$/u);
});

it("only accepts the rebuilt anonymous projection, rejecting hidden fields and substituted text", async () => {
  const { readyPublication } =
    await import("../scripts/maomao-release/publish-fusion-library-cos.mjs");
  const { readFile } = await import("node:fs/promises");
  const data = JSON.parse(
    await readFile(
      new URL("../resources/creative-library/ready.json", import.meta.url),
      "utf8"
    )
  );
  const result = await readyPublication(data);
  expect(JSON.parse(result.bytes)).toEqual(data);
  const changed = structuredClone(data);
  changed.stories[0].synopsis += "PRIVATE_TEST_PHRASE";
  await expect(readyPublication(changed)).rejects.toThrow(
    "Invalid automatic catalog"
  );
  const leaked = structuredClone(data);
  leaked.stories[0].sources = [];
  await expect(readyPublication(leaked)).rejects.toThrow(
    "Invalid automatic catalog"
  );
  const old = structuredClone(data);
  delete old.stories;
  expect(JSON.parse((await readyPublication(old)).bytes)).toEqual(old);
  const injected = structuredClone(data);
  injected.cards[0].zh.example = "PRIVATE_TEST_PHRASE";
  await expect(readyPublication(injected)).rejects.toThrow(
    "Invalid automatic catalog"
  );
  await expect(
    readyPublication({ ...data, filename: "private.txt" })
  ).rejects.toThrow("Invalid automatic catalog");
});
