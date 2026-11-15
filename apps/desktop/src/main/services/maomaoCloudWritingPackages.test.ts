import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  AgentTeamCatalogViewSchema,
  CloudAgentTeamPackageSchema,
  CloudSkillCatalogItemSchema,
  CloudWritingDefaultsSchema,
  defaultBuiltinSubagentSettings,
  type CloudSkillCatalogItem,
  type CloudSkillResolveResult
} from "@maomaoxiezuo/contracts";
import {
  cloudSkillDigest,
  extractCloudSkillBody,
  unpackCloudSkill
} from "./maomaoCloudSkillArchive";
import { buildCloudSkillRuntime } from "./maomaoCloudSkillContent";
import { MaomaoCloudTeamCatalog } from "./maomaoCloudTeamCatalog";
import { resolveAttachedSkill } from "../../../../../packages/pi-runtime-adapter/src/resolve-attached-skill";
import { AgentTeamConfigStore } from "../agent-team-config-store";
import { resolveAgentTeamRuntime } from "../agent-team-run-mode";
import { resolveAgentTeamModeAvailability } from "../../renderer/src/utils/agentTeamModeAvailability";
import { agentTeamMemberReferences } from "../../renderer/src/utils/agentTeamMemberReferences";
import {
  cloudWritingBundleEntries,
  cloudWritingSource,
  packageCloudWritingSkills
} from "../../../../../tools/package-cloud-writing-skills.mjs";

const manifest = JSON.parse(
  await readFile(join(cloudWritingSource, "manifest.json"), "utf8")
);
const json = async (name: string) =>
  JSON.parse(await readFile(join(cloudWritingSource, name), "utf8"));
const digest = (value: Buffer) =>
  createHash("sha256").update(value).digest("hex");
const directories: string[] = [];

function catalogItem(skillId: string, name: string, tags: string[]) {
  return CloudSkillCatalogItemSchema.parse({
    skillId,
    name,
    tags,
    status: "published",
    enabledClients: ["maomaoxiezuo"],
    latestByChannel: { stable: manifest.contentVersion }
  });
}

function resolvedArchive(
  item: CloudSkillCatalogItem,
  bytes: Buffer,
  files: string[]
): CloudSkillResolveResult {
  return {
    skillId: item.skillId,
    channel: "stable",
    resolvedVersion: manifest.contentVersion,
    artifactUrl: "https://example.test/fixture.zip",
    checksum: cloudSkillDigest(bytes),
    manifest: { entry: "SKILL.md", assets: files, remoteDependencies: [] },
    catalog: item
  };
}

afterEach(async () => {
  await Promise.all(
    directories.splice(0).map((dir) => rm(dir, { recursive: true }))
  );
});

describe("short drama cloud writing delivery", () => {
  it("runs 17 screenplay members as the novel default without creating any book binding", async () => {
    const { profile } = CloudAgentTeamPackageSchema.parse(
      await json("maomao-shortdrama-team/agent-team.json")
    );
    const root = await mkdtemp(join(tmpdir(), "maomao-direct-drama-team-"));
    directories.push(root);
    const cloud = {
      load: async () => ({
        teams: [profile],
        enabledTeamIds: { script: profile.id },
        builtinSubagents: defaultBuiltinSubagentSettings()
      })
    };
    const store = new AgentTeamConfigStore(root, cloud);
    const selected = await store.setEnabled({
      teamId: profile.id,
      enabled: true,
      workspaceType: "long"
    });
    expect(selected.bookBindings).toBeUndefined();
    expect(selected.enabledTeamIds).toEqual({
      long: profile.id,
      script: profile.id
    });
    const publicView = AgentTeamCatalogViewSchema.parse(selected);
    expect(
      resolveAgentTeamModeAvailability({
        catalog: publicView,
        workspaceType: "long",
        parentAgentId: "long",
        bookId: "novel",
        loaded: true,
        loading: false,
        loadError: null
      }).available
    ).toBe(true);
    const references = agentTeamMemberReferences(
      publicView,
      "long",
      "long",
      "novel"
    );
    expect(references).toHaveLength(17);
    const runtime = await resolveAgentTeamRuntime(
      "team",
      { workspaceType: "long", parentAgentId: "long", bookId: "novel" },
      {
        resolveDefinitions: (...args) => store.resolve(...args),
        resolveParallelSubagents: (...args) =>
          store.parallelSubagentsEnabled(...args),
        resolveModel: async () => undefined
      }
    );
    expect(runtime.subagentDefinitions?.map((member) => member.id)).toEqual(
      references.map((reference) => reference.id)
    );
    const reopened = new AgentTeamConfigStore(root, cloud);
    expect(await reopened.resolve("long", "long", "another-novel")).toEqual(
      runtime.subagentDefinitions
    );
    await expect(
      readFile(join(root, "config/agent-team-book-bindings.json"))
    ).rejects.toMatchObject({ code: "ENOENT" });
    const disabled = await reopened.setEnabled({
      teamId: profile.id,
      enabled: false,
      workspaceType: "long"
    });
    expect(disabled.enabledTeamIds).toEqual({ script: profile.id });
    expect(await reopened.resolve("long", "long", "novel")).toEqual([]);
    expect(await reopened.resolve("script", "script")).toHaveLength(17);
  });

  it("resolves all 17 cloud screenplay members for a bound novel and respects revocation", async () => {
    const { profile } = CloudAgentTeamPackageSchema.parse(
      await json("maomao-shortdrama-team/agent-team.json")
    );
    const root = await mkdtemp(join(tmpdir(), "maomao-drama-adaptation-"));
    directories.push(root);
    let authorized = true;
    const cloud = {
      load: async () => {
        if (!authorized) throw new Error("fixture access revoked");
        return {
          teams: [profile],
          enabledTeamIds: { script: profile.id },
          builtinSubagents: defaultBuiltinSubagentSettings()
        };
      }
    };
    const store = new AgentTeamConfigStore(root, cloud);
    expect(await store.resolve("long", "long", "novel")).toEqual([]);
    await store.setBookBinding({
      bookId: "novel",
      workspaceType: "long",
      teamIds: [profile.id]
    });

    const publicView = AgentTeamCatalogViewSchema.parse(await store.list());
    expect(
      resolveAgentTeamModeAvailability({
        catalog: publicView,
        workspaceType: "long",
        parentAgentId: "long",
        bookId: "novel",
        loaded: true,
        loading: false,
        loadError: null
      })
    ).toMatchObject({ available: true });
    const references = agentTeamMemberReferences(
      publicView,
      "long",
      "long",
      "novel"
    );
    expect(references).toHaveLength(17);
    expect(JSON.stringify(publicView)).not.toContain("systemPrompt");

    const runtime = await resolveAgentTeamRuntime(
      "team",
      {
        workspaceType: "long",
        parentAgentId: "long",
        bookId: "novel"
      },
      {
        resolveDefinitions: (...args) => store.resolve(...args),
        resolveParallelSubagents: (...args) =>
          store.parallelSubagentsEnabled(...args),
        resolveModel: async () => {
          throw new Error("inherited model must not be resolved");
        }
      }
    );
    expect(runtime.subagentDefinitions?.map((member) => member.id)).toEqual(
      references.map((reference) => reference.id)
    );
    expect(runtime.parallelSubagents).toBe(true);
    expect(
      await new AgentTeamConfigStore(root, cloud).resolve(
        "long",
        "long",
        "novel"
      )
    ).toEqual(runtime.subagentDefinitions);
    expect(await store.resolve("long", "long", "other-novel")).toEqual([]);
    expect(await store.resolve("script", "script")).toHaveLength(17);
    expect(
      JSON.parse(
        await readFile(
          join(root, "config/agent-team-book-bindings.json"),
          "utf8"
        )
      )
    ).toEqual({ version: 1, bindings: { novel: [profile.id] } });
    expect(
      await readFile(join(root, "config/agent-team-profiles.json"), "utf8")
    ).not.toContain("systemPrompt");

    authorized = false;
    await expect(store.resolve("long", "long", "novel")).rejects.toThrow(
      "fixture access revoked"
    );
    authorized = true;
    await store.setBookBinding({
      bookId: "novel",
      workspaceType: "long",
      teamIds: []
    });
    expect(await store.resolve("long", "long", "novel")).toEqual([]);
  });

  it("roundtrips every delivered ZIP through the real authorized runtime format", async () => {
    const output = await mkdtemp(join(tmpdir(), "maomao-drama-delivery-"));
    directories.push(output);
    const delivered = await packageCloudWritingSkills(output);
    const receipt = JSON.parse(
      await readFile(join(output, "delivery-manifest.json"), "utf8")
    );
    expect(delivered.bundles).toBe(5);
    expect(
      receipt.bundles.map((entry: { purpose: string }) => entry.purpose)
    ).toEqual(["team", "market", "story", "screenplay", "review"]);
    for (const entry of receipt.bundles) {
      const bytes = await readFile(join(output, entry.filename));
      expect(digest(bytes)).toBe(entry.sha256);
      const metadata = await json(`${entry.skillId}/skill.publish.json`);
      expect(metadata.skillId).toBe(entry.skillId);
      expect(metadata.displayName).toBe(entry.name);
      expect(metadata.offlineCapable).toBe(false);
      expect(metadata.remoteDependencies).toEqual([]);
      const item = catalogItem(
        entry.skillId,
        metadata.displayName,
        metadata.tags
      );
      const resolved = resolvedArchive(
        item,
        bytes,
        entry.files.map((f: { path: string }) => f.path)
      );
      const bundle = await unpackCloudSkill(resolved, bytes);
      const runtime = buildCloudSkillRuntime(item, resolved, bundle);
      const loaded = resolveAttachedSkill(
        `cloud:${item.skillId}`,
        runtime,
        () => true
      );
      expect(loaded.status).toBe("found");
      expect(runtime.some((resource) => !resource.content.trim())).toBe(false);
      expect(
        runtime.some((resource) => resource.title.includes("agent-team.json"))
      ).toBe(false);
      for (const reference of runtime.slice(1))
        expect(
          resolveAttachedSkill(reference.id, runtime, () => true).status
        ).toBe("found");
      for (const file of entry.files) {
        const content = await readFile(
          join(cloudWritingSource, entry.skillId, file.path)
        );
        expect(digest(content)).toBe(file.sha256);
      }
      await expect(
        unpackCloudSkill({ ...resolved, checksum: "0".repeat(64) }, bytes)
      ).rejects.toThrow("Checksum mismatch");
    }
  });

  it("keeps metadata, frontmatter, local references and source attribution complete", async () => {
    for (const item of manifest.bundles) {
      const root = join(cloudWritingSource, item.skillId);
      const entries = await cloudWritingBundleEntries(root);
      const names = new Set(
        entries.map((entry: { name: string }) => entry.name)
      );
      const entry = await readFile(join(root, "SKILL.md"), "utf8");
      const parsed = extractCloudSkillBody(entry);
      expect(parsed.name).toBe(item.skillId);
      expect(parsed.description.length).toBeGreaterThan(10);
      expect(names.has("NOTICE.md")).toBe(true);
      for (const file of entries) {
        if (!file.name.endsWith(".md")) continue;
        for (const match of file.data
          .toString("utf8")
          .matchAll(/\]\(([^)]+)\)/gu)) {
          const link = match[1]!;
          if (/^(?:https?:|#)/u.test(link)) continue;
          const target = decodeURIComponent(link.split("#")[0]!);
          expect(
            names.has(
              resolve(dirname(file.name), target).slice(resolve(".").length + 1)
            ),
            `${item.skillId}/${file.name}: ${link}`
          ).toBe(true);
        }
      }
    }
    expect(manifest.copiedFiles).toHaveLength(27);
    for (const copy of manifest.copiedFiles) {
      const source = manifest.sources.find(
        (item: { id: string }) => item.id === copy.source
      );
      expect(source.license).toBe("MIT");
      expect(source.commit).toMatch(/^[a-f0-9]{40}$/u);
      expect(
        digest(await readFile(join(cloudWritingSource, copy.bundle, copy.path)))
      ).toBe(copy.adaptedSha256);
      if (copy.adaptation === "verbatim")
        expect(
          digest(
            await readFile(join(cloudWritingSource, copy.bundle, copy.path))
          )
        ).toBe(copy.sha256);
      expect(
        await readFile(
          join(cloudWritingSource, copy.bundle, `LICENSE-${copy.source}.txt`),
          "utf8"
        )
      ).toContain("Permission is hereby granted");
    }
  });

  it("loads the native script team via the existing defaults catalog while preserving selections", async () => {
    const payload = CloudAgentTeamPackageSchema.parse(
      await json("maomao-shortdrama-team/agent-team.json")
    );
    const reference = await json("defaults-team-reference.json");
    expect(reference.teamId).toBe(payload.profile.id);
    expect(payload.profile.workspaceType).toBe("script");
    const members = payload.profile.settings.teams.flatMap(
      (team) => team.subagents
    );
    expect(members).toHaveLength(17);
    expect(new Set(members.map((member) => member.id)).size).toBe(17);
    expect(
      members.some((member) =>
        ["drama_assets", "drama_storyboard"].includes(member.id)
      )
    ).toBe(false);
    expect(
      members.every(
        (member) =>
          member.agentMode === "pure-read" &&
          member.modelMode === "inherit" &&
          !member.draw
      )
    ).toBe(true);
    const existing = {
      ...structuredClone(payload),
      profile: {
        ...payload.profile,
        id: "fixture-existing-script",
        name: "Existing fixture"
      }
    };
    const defaults = CloudWritingDefaultsSchema.parse({
      format: "maomao-writing-defaults",
      version: 1,
      enabledTeamIds: { script: existing.profile.id },
      builtinSubagents: defaultBuiltinSubagentSettings(),
      teams: [
        { skillId: "fixture-existing-team", teamId: existing.profile.id },
        reference
      ]
    });
    const metadata = await json("maomao-shortdrama-team/skill.publish.json");
    const items = [
      catalogItem("maomao-writing-defaults", "Defaults fixture", []),
      catalogItem("fixture-existing-team", "Existing fixture", metadata.tags),
      catalogItem(reference.skillId, "Script fixture", metadata.tags)
    ];
    const resources: Record<string, unknown> = {
      "maomao-writing-defaults/defaults.json": defaults,
      "fixture-existing-team/agent-team.json": existing,
      [`${reference.skillId}/agent-team.json`]: payload
    };
    const requests: string[] = [];
    let visibleItems = items;
    const catalog = new MaomaoCloudTeamCatalog({
      syncCatalog: async () => ({ items: visibleItems, skills: visibleItems }),
      readPrivateResource: async (skillId, resource) => {
        requests.push(`${skillId}/${resource}`);
        return JSON.stringify(resources[`${skillId}/${resource}`]);
      }
    });
    const snapshot = await catalog.load();
    expect(snapshot.teams.map((team) => team.id)).toEqual([
      existing.profile.id,
      payload.profile.id
    ]);
    expect(snapshot.enabledTeamIds).toEqual(defaults.enabledTeamIds);
    const publicView = AgentTeamCatalogViewSchema.parse(snapshot);
    expect(JSON.stringify(publicView)).not.toContain("systemPrompt");
    visibleItems = items.filter((item) => item.skillId !== reference.skillId);
    requests.length = 0;
    const revoked = await catalog.load();
    expect(revoked.teams.map((team) => team.id)).toEqual([existing.profile.id]);
    expect(requests).not.toContain(`${reference.skillId}/agent-team.json`);
  });
});
