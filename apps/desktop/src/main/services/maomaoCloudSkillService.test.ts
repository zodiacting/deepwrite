import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  mkdtemp,
  readFile,
  readdir,
  rm,
  mkdir,
  writeFile
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type {
  CloudSkillCatalogItem,
  CloudSkillRuntimeSkill,
  CloudSkillResolveResult
} from "@maomaoxiezuo/contracts";
import { createZip } from "../zip-writer";
import {
  cloudWritingSource,
  packageCloudWritingSkills
} from "../../../../../tools/package-cloud-writing-skills.mjs";
import { buildCloudSkillRuntime } from "./maomaoCloudSkillContent";
import { unpackCloudSkill } from "./maomaoCloudSkillArchive";

vi.mock("electron", () => ({
  app: {
    getPath: () => "/tmp/unused-cloud-skill-singleton",
    getVersion: () => "1.6.3"
  }
}));
vi.mock("./maomaoAuthService", () => ({
  maomaoAuthService: { getBootstrapCredential: vi.fn() }
}));
import { maomaoAuthService } from "./maomaoAuthService";
import {
  extractCloudSkillBody,
  MaomaoCloudSkillService
} from "./maomaoCloudSkillService";
import { cloudSkillDigest } from "./maomaoCloudSkillArchive";

let directory: string;
let service: MaomaoCloudSkillService;
const fetchMock = vi.fn();
const item: CloudSkillCatalogItem = {
  skillId: "skill-a",
  slug: "skill-a",
  name: "叙事节奏",
  summary: "节奏检查方法",
  tags: [],
  status: "published",
  enabledClients: ["maomaoxiezuo"],
  defaultChannel: "stable",
  latestByChannel: { stable: "1.0.0" }
};
const body =
  "---\nname: narrative-pacing\ndescription: 节奏规则\n---\n\n先做冲突检查。";
function artifact(extra: Array<{ name: string; data: Buffer }> = []) {
  return createZip([{ name: "SKILL.md", data: Buffer.from(body) }, ...extra]);
}
function resolve(
  bytes: Buffer,
  patch: Partial<CloudSkillResolveResult> = {}
): CloudSkillResolveResult {
  return {
    skillId: "skill-a",
    channel: "stable",
    resolvedVersion: "1.0.0",
    artifactUrl:
      "/api/desktop/skills/artifacts/skill-a/1.0.0?client=maomaoxiezuo",
    checksum: cloudSkillDigest(bytes),
    manifest: { entry: "SKILL.md", assets: [], remoteDependencies: [] },
    catalog: item,
    ...patch
  };
}
function server(
  bytes = artifact(),
  patch: Partial<CloudSkillResolveResult> = {}
) {
  fetchMock.mockImplementation(async (url: URL) => {
    if (url.pathname.endsWith("/catalog"))
      return Response.json({ items: [item] });
    if (url.pathname.endsWith("/resolve"))
      return Response.json(resolve(bytes, patch));
    if (url.pathname.includes("/artifacts/")) {
      expect(url.searchParams.get("client")).toBe("maomaoxiezuo");
      return new Response(new Uint8Array(bytes), {
        headers: { "content-type": "application/zip" }
      });
    }
    throw new Error("Unexpected cloud skill endpoint");
  });
}
beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "maomao-cloud-skill-test-"));
  service = new MaomaoCloudSkillService({
    userData: directory,
    appVersion: () => "1.6.3"
  });
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.mocked(maomaoAuthService.getBootstrapCredential).mockReset();
  vi.mocked(maomaoAuthService.getBootstrapCredential).mockResolvedValue({
    baseUrl: "https://example.test",
    sessionId: "00000000-0000-4000-8000-000000000001",
    accessToken: "test-token"
  });
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(directory, { recursive: true, force: true });
});

describe("毛毛 cloud skill preparation", () => {
  it("asks for sign-in when the session is missing and makes no skill request", async () => {
    vi.mocked(maomaoAuthService.getBootstrapCredential).mockResolvedValue(null);
    await expect(service.syncCatalog()).rejects.toThrow("重新登录");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not fetch or prepare cloud skills without a user selection", async () => {
    expect(await service.readRuntimeSkills()).toEqual({
      skills: [],
      notices: []
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("prepares only selected packages and keeps concurrent selections separate", async () => {
    const other = { ...item, skillId: "skill-b", name: "其它方法" };
    vi.spyOn(service, "syncCatalog").mockResolvedValue({
      items: [item, other],
      skills: [item, other]
    });
    const install = vi
      .spyOn(service, "ensureInstalled")
      .mockImplementation(async (skillId) => [
        {
          id: `cloud:${skillId}`,
          skillId,
          version: "1.0.0",
          title: skillId,
          description: "测试方法",
          content: `PRIVATE_BODY_${skillId}`,
          source: "attached-skill",
          kind: "other"
        }
      ]);
    const [first, second] = await Promise.all([
      service.readRuntimeSkills([item.skillId]),
      service.readRuntimeSkills([other.skillId])
    ]);
    expect(first.skills.map((skill) => skill.skillId)).toEqual([item.skillId]);
    expect(second.skills.map((skill) => skill.skillId)).toEqual([
      other.skillId
    ]);
    expect(install.mock.calls.map(([skillId]) => skillId)).toEqual([
      item.skillId,
      other.skillId
    ]);
    install.mockClear();
    await service.readRuntimeSkills([item.skillId]);
    expect(install).toHaveBeenCalledExactlyOnceWith(item.skillId, {
      channel: "stable"
    });
  });

  it("extracts frontmatter and keeps plain Markdown", () => {
    expect(extractCloudSkillBody(body)).toEqual({
      name: "narrative-pacing",
      description: "节奏规则",
      body: "先做冲突检查。"
    });
    expect(extractCloudSkillBody("直接执行这条规则。").body).toBe(
      "直接执行这条规则。"
    );
  });

  it("installs the MAOMAO writing release and attaches its reference files", async () => {
    const bytes = artifact([
      { name: "references/checklist.md", data: Buffer.from("先查章末钩子。") }
    ]);
    server(bytes);
    const result = await service.readRuntimeSkills([item.skillId]);

    expect(String(fetchMock.mock.calls[0]![0])).toBe(
      "https://example.test/api/desktop/skills/catalog?client=maomaoxiezuo"
    );
    const [, init] = fetchMock.mock.calls.find(([url]) =>
      url.pathname.endsWith("/resolve")
    )!;
    expect(JSON.parse(init.body)).toEqual({
      skillId: "skill-a",
      channel: "stable",
      appVersion: "1.6.3",
      agentType: "",
      client: "maomaoxiezuo"
    });
    expect(result.notices).toEqual([]);
    expect(result.skills).toEqual([
      expect.objectContaining({
        id: "cloud:skill-a",
        version: "1.0.0",
        title: "云端技能 · 叙事节奏",
        description: "节奏检查方法",
        kind: "other",
        source: "attached-skill"
      }),
      expect.objectContaining({
        title: "云端技能 · 叙事节奏 / references/checklist.md"
      })
    ]);
    expect(result.skills[0]!.content).toContain("先做冲突检查。");
    expect(result.skills[0]!.content).toContain("references/checklist.md");
    expect(result.skills[1]!.content).toContain("先查章末钩子。");
    expect(result.skills[0]!.content).not.toContain("description:");
    await expect(
      readFile(
        path.join(directory, "maomao-cloud-skills", "skill-a", "1.0.0.zip")
      )
    ).rejects.toThrow();
    expect(await readdir(directory)).toEqual([]);
  });

  it("keeps four writing packages and all five packages within the runtime resource cap", async () => {
    const output = path.join(directory, "packages");
    await packageCloudWritingSkills(output, { includeLegacyTeams: true });
    const receipt = JSON.parse(
      await readFile(path.join(output, "delivery-manifest.json"), "utf8")
    );
    const runtimes = new Map<string, CloudSkillRuntimeSkill[]>();
    const items: CloudSkillCatalogItem[] = [];
    for (const entry of receipt.bundles) {
      const bytes = await readFile(path.join(output, entry.filename));
      const publishMetadata = JSON.parse(
        await readFile(
          path.join(cloudWritingSource, entry.skillId, "skill.publish.json"),
          "utf8"
        )
      );
      const catalogItem: CloudSkillCatalogItem = {
        skillId: entry.skillId,
        slug: entry.skillId,
        name: publishMetadata.displayName,
        summary: publishMetadata.summary,
        tags: publishMetadata.tags,
        status: "published",
        enabledClients: ["maomaoxiezuo"],
        defaultChannel: "stable",
        latestByChannel: { stable: "1.2.0" }
      };
      const resolved: CloudSkillResolveResult = {
        skillId: entry.skillId,
        channel: "stable",
        resolvedVersion: "1.2.0",
        artifactUrl: "/fixture.zip",
        checksum: cloudSkillDigest(bytes),
        manifest: {
          entry: "SKILL.md",
          assets: entry.files.map((file: { path: string }) => file.path),
          remoteDependencies: []
        },
        catalog: catalogItem
      };
      const bundle = await unpackCloudSkill(resolved, bytes);
      items.push(catalogItem);
      runtimes.set(
        entry.skillId,
        buildCloudSkillRuntime(catalogItem, resolved, bundle)
      );
    }
    vi.spyOn(service, "syncCatalog").mockResolvedValue({
      items,
      skills: items
    });
    vi.spyOn(service, "ensureInstalled").mockImplementation(async (skillId) => {
      const runtime = runtimes.get(skillId);
      if (!runtime) throw new Error("Missing packaged runtime fixture");
      return runtime;
    });

    const writingIds = receipt.bundles
      .filter((entry: { purpose: string }) => entry.purpose !== "market")
      .map((entry: { skillId: string }) => entry.skillId);
    const fourPackages = await service.readRuntimeSkills(writingIds);
    expect(fourPackages.skills).toHaveLength(58);
    expect(fourPackages.notices).toEqual([]);
    for (const skillId of writingIds)
      expect(
        fourPackages.skills.some(
          (resource) =>
            resource.skillId === skillId &&
            resource.title.endsWith(" / references/ai-drama-delivery.md")
        )
      ).toBe(true);

    const allPackageIds = receipt.bundles.map(
      (entry: { skillId: string }) => entry.skillId
    );
    const allPackages = await service.readRuntimeSkills(allPackageIds);
    expect(allPackages.skills).toHaveLength(61);
    expect(allPackages.notices).toEqual([]);
    expect(
      allPackages.skills.some(
        (resource) =>
          resource.skillId === "maomao-drama-quality-review" &&
          resource.title.endsWith(" / references/acceptance-cases.md")
      )
    ).toBe(true);
  });

  it("does not prepare releases authorized only for another client", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ items: [{ ...item, enabledClients: ["aionui"] }] })
    );
    expect(await service.readRuntimeSkills([item.skillId])).toEqual({
      skills: [],
      notices: []
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rechecks authorization on each send while reusing installed releases", async () => {
    server();
    await service.readRuntimeSkills([item.skillId]);
    await service.readRuntimeSkills([item.skillId]);
    expect(
      fetchMock.mock.calls.filter(([url]) =>
        url.pathname.includes("/artifacts/")
      )
    ).toHaveLength(1);
    expect(
      fetchMock.mock.calls.filter(([url]) => url.pathname.endsWith("/catalog"))
    ).toHaveLength(2);
    fetchMock.mockImplementation(async () => Response.json({ items: [] }));
    expect(await service.readRuntimeSkills([item.skillId])).toEqual({
      skills: [],
      notices: []
    });
  });

  it("retries with refreshed credentials after 401", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response("", { status: 401 }))
      .mockResolvedValueOnce(Response.json({ items: [] }));
    vi.mocked(maomaoAuthService.getBootstrapCredential)
      .mockResolvedValueOnce({
        baseUrl: "https://example.test",
        sessionId: "00000000-0000-4000-8000-000000000001",
        accessToken: "old-test-token"
      })
      .mockResolvedValueOnce({
        baseUrl: "https://example.test",
        sessionId: "00000000-0000-4000-8000-000000000001",
        accessToken: "new-test-token"
      });
    await service.syncCatalog();
    expect(maomaoAuthService.getBootstrapCredential).toHaveBeenNthCalledWith(
      2,
      { forceRefresh: true, rejectedAccessToken: "old-test-token" }
    );
    expect(fetchMock.mock.calls[1]![1].headers.Authorization).toBe(
      "Bearer new-test-token"
    );
  });

  it("does not load cached skills after access is denied", async () => {
    server();
    await service.readRuntimeSkills([item.skillId]);
    fetchMock.mockResolvedValue(new Response("", { status: 403 }));
    await expect(service.readRuntimeSkills([item.skillId])).rejects.toThrow(
      "HTTP 403"
    );
  });

  it("rejects checksum mismatches without creating a usable installation", async () => {
    server(artifact(), { checksum: "a".repeat(64) });
    const result = await service.readRuntimeSkills([item.skillId]);
    expect(result.skills).toEqual([]);
    expect(result.notices[0]).toContain("Checksum mismatch");
    const files = await readdir(
      path.join(directory, "maomao-cloud-skills", "skill-a")
    ).catch(() => []);
    expect(files).toEqual([]);
  });

  it("rejects traversal archives and leaves no staging files", async () => {
    const bytes = artifact([
      { name: "../escaped.txt", data: Buffer.from("bad") }
    ]);
    server(bytes);
    const result = await service.readRuntimeSkills([item.skillId]);
    expect(result.skills).toEqual([]);
    expect(result.notices).toHaveLength(1);
    await expect(
      readFile(path.join(directory, "maomao-cloud-skills", "escaped.txt"))
    ).rejects.toThrow();
    expect(await readdir(directory)).toEqual([]);
  });

  it("rejects artifact redirects to a different origin before sending a token", async () => {
    server(artifact(), {
      artifactUrl: "https://another.example.test/skills.zip"
    });
    const result = await service.readRuntimeSkills([item.skillId]);
    expect(result.skills).toEqual([]);
    expect(fetchMock.mock.calls).toHaveLength(2);
    expect(result.notices[0]).toContain("desktop skill API");
  });

  it("uses the published canary channel when stable has no release", async () => {
    server(artifact(), { channel: "canary" });
    const canary = { ...item, latestByChannel: { canary: "1.0.0" } };
    const original = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((url, init) =>
      url.pathname.endsWith("/catalog")
        ? Promise.resolve(Response.json({ items: [canary] }))
        : original(url, init)
    );
    expect(
      (await service.readRuntimeSkills([item.skillId])).skills
    ).toHaveLength(1);
    const [, init] = fetchMock.mock.calls.find(([url]) =>
      url.pathname.endsWith("/resolve")
    )!;
    expect(JSON.parse(init.body).channel).toBe("canary");
  });

  it("reports mandatory remote capabilities instead of claiming the skill is callable", async () => {
    server(artifact(), {
      manifest: {
        entry: "SKILL.md",
        assets: [],
        remoteDependencies: [
          {
            type: "mcp",
            serviceId: "external-service",
            displayName: "外部工具",
            required: true
          }
        ]
      }
    });
    const result = await service.readRuntimeSkills([item.skillId]);
    expect(result.skills).toEqual([]);
    expect(result.notices[0]).toContain("外部工具");
    expect(fetchMock.mock.calls).toHaveLength(2);
  });

  it("discards cloud preparation if the logged-in account changes", async () => {
    server();
    const original = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url, init) => {
      const result = await original(url, init);
      if (url.pathname.endsWith("/resolve")) service.invalidateRuntimeCache();
      return result;
    });
    await expect(service.readRuntimeSkills([item.skillId])).rejects.toThrow(
      "account changed"
    );
  });

  it("accepts direct and enveloped responses and filters disabled or other-client skills", async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        success: true,
        data: {
          items: [
            item,
            { ...item, skillId: "skill-b", enabledClients: ["another-client"] },
            { ...item, skillId: "skill-c", status: "disabled" }
          ]
        }
      })
    );
    expect(
      (await service.syncCatalog()).items.map((skill) => skill.skillId)
    ).toEqual(["skill-a"]);
  });

  it("returns a visible omission when the protocol skill count is exceeded", async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        items: Array.from({ length: 65 }, (_, index) => ({
          ...item,
          skillId: "skill-" + index
        }))
      })
    );
    const installing = vi
      .spyOn(service, "ensureInstalled")
      .mockRejectedValue(new Error("unavailable"));
    const result = await service.readRuntimeSkills(
      Array.from({ length: 65 }, (_, index) => "skill-" + index)
    );
    expect(installing).toHaveBeenCalledTimes(64);
    expect(result.notices[0]).toContain("1 skills were omitted");
  });

  it("removes the previous app-generated downloadable cache during initialization", async () => {
    const old = path.join(directory, "maomao-cloud-skills", "skill-a");
    await mkdir(old, { recursive: true });
    await writeFile(path.join(old, "SKILL.md"), "old plaintext cache");
    await service.init();
    await expect(readdir(old)).rejects.toThrow();
  });

  it("reauthorizes private team JSON without writing it or exposing it as a skill", async () => {
    const bytes = artifact([
      {
        name: "agent-team.json",
        data: Buffer.from('{"prompt":"PRIVATE_TEAM_BODY"}')
      }
    ]);
    server(bytes, {
      manifest: {
        entry: "SKILL.md",
        assets: ["agent-team.json"],
        remoteDependencies: []
      }
    });
    expect(
      await service.readPrivateResource(item.skillId, "agent-team.json")
    ).toContain("PRIVATE_TEAM_BODY");
    expect(
      await service.readPrivateResource(item.skillId, "agent-team.json")
    ).toContain("PRIVATE_TEAM_BODY");
    expect(
      fetchMock.mock.calls.filter(([url]) => url.pathname.endsWith("/resolve"))
    ).toHaveLength(2);
    expect(
      fetchMock.mock.calls.filter(([url]) =>
        url.pathname.includes("/artifacts/")
      )
    ).toHaveLength(1);
    const runtime = await service.readRuntimeSkills([item.skillId]);
    expect(JSON.stringify(runtime)).not.toContain("PRIVATE_TEAM_BODY");
    expect(await readdir(directory)).toEqual([]);
    fetchMock.mockResolvedValue(new Response("", { status: 403 }));
    await expect(
      service.readPrivateResource(item.skillId, "agent-team.json")
    ).rejects.toThrow("HTTP 403");
  });

  it("keeps oversized instructions and references callable in bounded parts", async () => {
    const entry = "长正文\n".repeat(30_000) + "ENTRY_END";
    const reference = "参考方法\n".repeat(35_000) + "REFERENCE_END";
    const bytes = createZip([
      { name: "SKILL.md", data: Buffer.from(entry) },
      { name: "references/large.md", data: Buffer.from(reference) }
    ]);
    server(bytes);
    const prepared = await service.readRuntimeSkills([item.skillId]);
    expect(prepared.notices).toEqual([]);
    expect(
      prepared.skills.every((skill) => skill.content.length <= 100_000)
    ).toBe(true);
    expect(prepared.skills[0]!.id).toBe("cloud:skill-a");
    expect(prepared.skills[0]!.content).toContain("cloud:skill-a:part-2");
    expect(
      prepared.skills.find((skill) => skill.id === "cloud:skill-a:part-2")!
        .content
    ).toContain("ENTRY_END");
    expect(prepared.skills.map((skill) => skill.content).join("")).toContain(
      "REFERENCE_END"
    );
  });

  it("coalesces concurrent syncCatalog and resolveSkill requests into one network call each", async () => {
    server();
    const [catA, catB, catC] = await Promise.all([
      service.syncCatalog(),
      service.syncCatalog(),
      service.syncCatalog()
    ]);
    expect(catA).toEqual(catB);
    expect(catB).toEqual(catC);
    expect(
      fetchMock.mock.calls.filter(([url]) => url.pathname.endsWith("/catalog"))
    ).toHaveLength(1);

    const [resA, resB] = await Promise.all([
      service.resolveSkill(item.skillId),
      service.resolveSkill(item.skillId)
    ]);
    expect(resA).toEqual(resB);
    expect(
      fetchMock.mock.calls.filter(([url]) => url.pathname.endsWith("/resolve"))
    ).toHaveLength(1);
  });
});
