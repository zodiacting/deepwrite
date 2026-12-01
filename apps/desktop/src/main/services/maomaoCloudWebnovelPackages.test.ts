import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import {
  AgentTeamCatalogViewSchema,
  ATTACHED_CONTEXT_MAX_ITEMS,
  CLOUD_WRITING_DEFAULTS_ID,
  CloudWritingDefaultsSchema,
  defaultBuiltinSubagentSettings,
  type CloudSkillCatalogItem
} from "@maomaoxiezuo/contracts";
import {
  CLOUD_WRITING_SUITES,
  cloudWritingSource,
  cloudWritingSourceForSuite,
  cloudWritingBundleEntries,
  packageCloudWritingSkills,
  packageCloudWritingSuite
} from "../../../../../tools/package-cloud-writing-skills.mjs";
import {
  validateCloudWritingBundle,
  validateCloudWritingMarkdownLinks
} from "../../../../../tools/cloud-writing-suite-validation.mjs";
import { resolveAttachedSkill } from "../../../../../packages/pi-runtime-adapter/src/resolve-attached-skill";
import { selectRelevantSkillReferences } from "../../../../../packages/pi-runtime-adapter/src/workspace-selected-skills";
import { shortWorkspace } from "../../../../../packages/pi-runtime-adapter/src/short-agent-tools.test-support";
import { workspace } from "../../../../../packages/pi-runtime-adapter/src/long-agent-tools.test-support";
import { cloudSkillDigest, unpackCloudSkill } from "./maomaoCloudSkillArchive";
import { AgentTeamConfigStore } from "../agent-team-config-store";
import { MaomaoCloudTeamCatalog } from "./maomaoCloudTeamCatalog";
import {
  catalogItem,
  deliveredSuite,
  jsonFile,
  novelSuites,
  resolvedArchive,
  textFiles,
  type DeliveredSuite
} from "./maomaoCloudWebnovelPackages.test-support";

const run = promisify(execFile);
let root: string;
let delivered: DeliveredSuite[];
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "maomao-webnovel-integration-"));
  delivered = await Promise.all(
    novelSuites.map((suite) => deliveredSuite(root, suite))
  );
});
afterAll(async () => {
  if (root) await rm(root, { recursive: true, force: true });
});

describe("commercial web-novel suite delivery", () => {
  it.each(novelSuites)(
    "roundtrips every %s ZIP through authorized runtime parsing, without screenplay rules",
    async (suite) => {
      const delivery = delivered.find((item) => item.suite === suite)!;
      expect(delivery.result.bundles).toBe(
        suite === "webnovel-long" ? 4 : suite === "webnovel-short" ? 3 : 1
      );
      expect(delivery.runtime).toHaveLength(
        suite === "webnovel-long" ? 24 : suite === "webnovel-short" ? 15 : 15
      );
      if (suite === "webnovel-long" || suite === "webnovel-short") {
        const manifest = JSON.parse(
          await readFile(join(delivery.source, "manifest.json"), "utf8")
        ) as { contentVersion: string };
        const teamSkill = await readFile(
          join(
            delivery.source,
            suite === "webnovel-long"
              ? "maomao-webnovel-long-team/SKILL.md"
              : "maomao-webnovel-short-team/SKILL.md"
          ),
          "utf8"
        );
        const narrativeSkill = await readFile(
          join(
            delivery.source,
            suite === "webnovel-long"
              ? "maomao-webnovel-long-pacing/SKILL.md"
              : "maomao-webnovel-short-structure/SKILL.md"
          ),
          "utf8"
        );
        const roomContract = await readFile(
          join(
            delivery.source,
            suite === "webnovel-long"
              ? "maomao-webnovel-long-team/references/room-contract.md"
              : "maomao-webnovel-short-team/references/room-contract.md"
          ),
          "utf8"
        );
        expect(manifest.contentVersion).toBe("1.5.0");
        for (const bundle of delivery.receipt.bundles) {
          const publish = JSON.parse(
            await readFile(
              join(delivery.source, bundle.skillId, "skill.publish.json"),
              "utf8"
            )
          ) as { contentVersion: string; description: string };
          expect(publish.contentVersion).toBe("1.5.0");
          expect(publish.description).toContain("内容版本1.5.0");
          expect(publish.description).not.toContain("1.1.0");
        }
        const packageSkillId =
          suite === "webnovel-long"
            ? "maomao-webnovel-long-pacing"
            : "maomao-webnovel-short-structure";
        const narrativeCard = await readFile(
          join(
            delivery.source,
            packageSkillId,
            "references/narrative-track-and-pov.md"
          ),
          "utf8"
        );
        expect(narrativeCard.length).toBeGreaterThanOrEqual(2_200);
        expect(narrativeCard.length).toBeLessThanOrEqual(3_200);
        for (const phrase of [
          "短剧改编向",
          "正常网文向",
          "主角限知",
          "主角主动动作",
          "P0"
        ])
          expect(narrativeCard).toContain(phrase);
        expect(narrativeSkill).toContain("narrative-track-and-pov.md");
        for (const document of [teamSkill, roomContract]) {
          expect(document).toContain("短剧改编向");
          expect(document).toContain("正常网文向");
          expect(document).toContain("创作轨道");
          expect(document).toContain("视角锚点（POV）");
          expect(document).toContain("主角主动动作主语");
          expect(document).toContain("强制");
          expect(document).toContain("不可跳过");
          expect(document).toContain("自动");
          expect(document).toContain("P0");
          expect(document).toContain("1 轮");
        }
        const teamJson = JSON.stringify(delivery.team);
        for (const phrase of [
          "短剧改编向",
          "正常网文向",
          "主角本场目标与主动动作",
          "双轨能动性与视角 P0 拒收",
          "先剧透底牌再假蓄压",
          "未铺垫人物",
          "硬上限4人"
        ])
          expect(teamJson).toContain(phrase);
        expect(teamJson).not.toContain("承接（10%）");
        for (const document of [teamSkill, roomContract]) {
          expect(document).toContain("非机械字数配比");
          expect(document).toContain("先剧透底牌再假蓄压");
          expect(document).toContain("瞬移");
          expect(document).toContain("未铺垫人物");
          expect(document).toContain("25/75");
          expect(document).toContain("程序实测排版几何");
        }
        if (suite === "webnovel-short") {
          for (const document of [teamSkill, roomContract, teamJson]) {
            expect(document).not.toContain("每章目标 2000–3500");
            expect(document).not.toContain("主动拆章");
          }
        }
      } else {
        const manifest = JSON.parse(
          await readFile(join(delivery.source, "manifest.json"), "utf8")
        ) as { contentVersion: string };
        expect(manifest.contentVersion).toBe("1.3.0");
      }
      expect(delivery.runtime.length).toBeLessThan(
        ATTACHED_CONTEXT_MAX_ITEMS / 2
      );
      expect(new Set(delivery.runtime.map((skill) => skill.id)).size).toBe(
        delivery.runtime.length
      );
      for (const {
        entry,
        bytes,
        bundle,
        runtime,
        resolved
      } of delivery.bundles) {
        expect(bytes.length).toBe(entry.bytes);
        expect(cloudSkillDigest(bytes)).toBe(entry.sha256);
        // The fixed ZIP calendar is midnight 2026-11-15 in every build timezone.
        expect(bytes.readUInt16LE(10)).toBe(0);
        expect(bytes.readUInt16LE(12)).toBe(
          ((2026 - 1980) << 9) | (11 << 5) | 15
        );
        expect(bundle.resources.map((resource) => resource.name)).not.toContain(
          "references/ai-drama-delivery.md"
        );
        expect(JSON.stringify(bundle)).not.toContain(
          "【AI剧正文交付契约（由共享源生成）】"
        );
        const source = await cloudWritingBundleEntries(
          join(delivery.source, entry.skillId)
        );
        for (const file of source) {
          const receipt = entry.files.find((item) => item.path === file.name)!;
          expect(receipt.bytes).toBe(file.data.length);
          expect(receipt.sha256).toBe(cloudSkillDigest(file.data));
        }
        for (const skill of runtime)
          expect(resolveAttachedSkill(skill.id, runtime, () => true)).toEqual({
            status: "found",
            skill
          });
        await expect(
          unpackCloudSkill({ ...resolved, checksum: "0".repeat(64) }, bytes)
        ).rejects.toThrow("Checksum mismatch");
      }
      if (delivery.receipt.teamReference) {
        expect(
          await jsonFile(join(delivery.output, "defaults-team-reference.json"))
        ).toEqual(delivery.receipt.teamReference);
      } else {
        await expect(
          readFile(join(delivery.output, "defaults-team-reference.json"))
        ).rejects.toMatchObject({ code: "ENOENT" });
      }
      const instructions = await readFile(
        join(delivery.output, "上传与使用说明.md"),
        "utf8"
      );
      expect(instructions).toBe(
        await readFile(resolve("docs/网文创作团队与技能包.md"), "utf8")
      );
      const archive = await readFile(
        join(delivery.output, delivery.result.archive)
      );
      expect(cloudSkillDigest(archive)).toBe(delivery.result.sha256);
      const item = catalogItem(
        "delivery-fixture",
        "Suite fixture",
        delivery.receipt.contentVersion
      );
      const aggregateFiles = [
        "delivery-manifest.json",
        ...(delivery.receipt.teamReference
          ? ["defaults-team-reference.json"]
          : [])
      ];
      const aggregate = await unpackCloudSkill(
        {
          ...resolvedArchive(item, archive, aggregateFiles),
          manifest: {
            entry: "上传与使用说明.md",
            assets: aggregateFiles,
            remoteDependencies: []
          }
        },
        archive
      );
      expect(
        aggregate.resources.some(
          (resource) => resource.name === "delivery-manifest.json"
        )
      ).toBe(true);
      const rebuilt = await packageCloudWritingSuite(
        suite,
        join(root, `rebuilt-${suite}`)
      );
      expect(rebuilt.sha256).toBe(delivery.result.sha256);
    }
  );

  it("resolves both actual native teams through the cloud catalog, stores only ids, and rejects revoked authority", async () => {
    const teamDeliveries = delivered.filter((delivery) => delivery.team);
    const defaults = CloudWritingDefaultsSchema.parse({
      format: "maomao-writing-defaults",
      version: 1,
      enabledTeamIds: Object.fromEntries(
        teamDeliveries.map((delivery) => [
          delivery.team!.profile.workspaceType,
          delivery.team!.profile.id
        ])
      ),
      builtinSubagents: defaultBuiltinSubagentSettings(),
      teams: teamDeliveries.map((delivery) => delivery.receipt.teamReference!)
    });
    let items: CloudSkillCatalogItem[] = [
      catalogItem(CLOUD_WRITING_DEFAULTS_ID, "Defaults", "1.0.0"),
      ...teamDeliveries.flatMap((delivery) =>
        delivery.bundles.map((bundle) => bundle.item)
      )
    ];
    const requests: string[] = [];
    const catalog = new MaomaoCloudTeamCatalog({
      syncCatalog: async () => ({ items, skills: items }),
      readPrivateResource: async (skillId, resource) => {
        requests.push(`${skillId}/${resource}`);
        if (skillId === CLOUD_WRITING_DEFAULTS_ID)
          return JSON.stringify(defaults);
        const delivery = teamDeliveries.find(
          (delivery) => delivery.receipt.teamReference?.skillId === skillId
        )!;
        expect(resource).toBe("agent-team.json");
        return JSON.stringify(delivery.team);
      }
    });
    const disk = join(root, "isolated-profile");
    const store = new AgentTeamConfigStore(disk, catalog);
    const snapshot = await store.list();
    expect(snapshot.teams).toHaveLength(2);
    expect(
      JSON.stringify(AgentTeamCatalogViewSchema.parse(snapshot))
    ).not.toContain("systemPrompt");
    for (const delivery of teamDeliveries) {
      const profile = delivery.team!.profile;
      expect(profile.id).toBe(`maomao-${delivery.suite}-room-v1`);
      const type = profile.workspaceType;
      expect(type).toBe(delivery.suite === "webnovel-long" ? "long" : "short");
      const members = await store.resolve(type, type);
      expect(members).toHaveLength(4);
      expect(
        members.every(
          (member) =>
            member.agentMode === "pure-read" &&
            member.modelMode === "inherit" &&
            member.enabled
        )
      ).toBe(true);
      expect(members.map((member) => member.systemPrompt)).toEqual(
        profile.settings.teams[0]!.subagents.map(
          (member) => member.systemPrompt
        )
      );
      await store.setEnabled({
        teamId: profile.id,
        workspaceType: type,
        enabled: true
      });
      await store.setBookBinding({
        bookId: `book-${type}`,
        workspaceType: type,
        teamIds: [profile.id]
      });
      expect(
        await new AgentTeamConfigStore(disk, catalog).resolve(
          type,
          type,
          `book-${type}`
        )
      ).toHaveLength(4);
    }
    for (const content of await textFiles(disk)) {
      expect(content).not.toContain("systemPrompt");
      for (const delivery of teamDeliveries)
        expect(content).not.toContain(
          delivery.team!.profile.settings.teams[0]!.subagents[0]!.systemPrompt
        );
    }
    requests.length = 0;
    items = items.filter(
      (item) =>
        !teamDeliveries.some(
          (delivery) => item.skillId === delivery.receipt.teamReference?.skillId
        )
    );
    expect((await store.list()).teams).toEqual([]);
    expect(
      requests.every(
        (request) => request === `${CLOUD_WRITING_DEFAULTS_ID}/defaults.json`
      )
    ).toBe(true);
    expect(await store.resolve("long", "long")).toEqual([]);
    expect(await store.resolve("short", "short")).toEqual([]);
  });

  it.each([
    {
      suite: "webnovel-long",
      genre: "玄幻",
      prompt: "黄金三章",
      names: ["genre-xuanhuan-xianxia.md", "golden-three-chapters.md"]
    },
    {
      suite: "webnovel-short",
      genre: "追妻",
      prompt: "去AI味",
      names: ["genre-wife-chasing.md", "anti-ai-slop-short.md"]
    }
  ])(
    "matches actual authorized $suite cards by genre and craft while unrelated requests remain lazy",
    ({ suite, genre, prompt, names }) => {
      const delivery = delivered.find((delivery) => delivery.suite === suite)!;
      const attachedSkills = delivery.runtime;
      const entries = attachedSkills.filter((skill) =>
        /^cloud:[^:]+$/u.test(skill.id)
      );
      const current =
        suite === "webnovel-long"
          ? {
              longWorkspace: {
                ...workspace("long", "draft", "chapter_one"),
                genre
              }
            }
          : {
              shortWorkspace: {
                ...shortWorkspace("draft"),
                categories: [genre]
              }
            };
      const input = {
        runId: "run",
        sessionId: "session",
        prompt,
        workspaceContext: { ...current, attachedSkills }
      };
      const selected = selectRelevantSkillReferences(input, entries);
      expect(
        selected.map((skill) => skill.title.split("/").at(-1)!.trim()).sort()
      ).toEqual(names.sort());
      expect(
        selected.reduce((count, skill) => count + skill.content.length, 0)
      ).toBeLessThanOrEqual(8000);
      expect(
        selectRelevantSkillReferences(
          {
            ...input,
            prompt: "你好，请继续",
            workspaceContext: { attachedSkills }
          },
          entries
        )
      ).toEqual([]);
      expect(selectRelevantSkillReferences(input, [])).toEqual([]);
    }
  );

  it("matches the packaged history exemplar for a bare chapter prompt", () => {
    const delivery = delivered.find(
      (item) => item.suite === "webnovel-exemplars"
    )!;
    const entries = delivery.runtime.filter((skill) =>
      /^cloud:[^:]+$/u.test(skill.id)
    );
    const selected = selectRelevantSkillReferences(
      {
        runId: "exemplar-match",
        sessionId: "exemplar-match-session",
        prompt: "写第4章",
        workspaceContext: {
          longWorkspace: {
            ...workspace("long", "draft", "chapter_one"),
            title: "《大宋败家子》",
            genre: "历史"
          },
          attachedSkills: delivery.runtime
        }
      },
      entries
    );
    expect(selected).toHaveLength(1);
    expect(selected[0]!.title).toContain("exemplar-history-prodigal.md");
  });

  it.each(["webnovel-long", "webnovel-short"] as const)(
    "auto-matches the %s POV card from the full narrative-mode anchor",
    (suite) => {
      const delivery = delivered.find((item) => item.suite === suite)!;
      const entries = delivery.runtime.filter((skill) =>
        /^cloud:[^:]+$/u.test(skill.id)
      );
      const agentsMd = `${"Unrelated writing note. ".repeat(60)}\n<!-- maomao:narrative-mode:start -->\n<!-- mode: shortdrama_adapted -->\n创作轨道：短剧改编向；主角视角锚点与能动性。\n<!-- maomao:narrative-mode:end -->`;
      const workspaceContext =
        suite === "webnovel-long"
          ? {
              longWorkspace: {
                ...workspace("long", "draft", "chapter_one"),
                agentsMd
              }
            }
          : {
              shortWorkspace: {
                ...shortWorkspace("draft"),
                agentsMd
              }
            };
      const selected = selectRelevantSkillReferences(
        {
          runId: "narrative-mode-match",
          sessionId: "narrative-mode-match-session",
          prompt: "继续",
          workspaceContext: {
            ...workspaceContext,
            attachedSkills: delivery.runtime
          }
        },
        entries
      );
      expect(
        selected.some((skill) =>
          skill.title.includes("narrative-track-and-pov.md")
        )
      ).toBe(true);
    }
  );

  it("resolves every relative Markdown link in all suites and keeps combined resources within the attachment budget", async () => {
    let links = 0;
    for (const delivery of delivered)
      for (const entry of delivery.receipt.bundles)
        links += validateCloudWritingMarkdownLinks(
          await cloudWritingBundleEntries(join(delivery.source, entry.skillId))
        );
    expect(links).toBe(38);
    const exemplars = delivered.find(
      (delivery) => delivery.suite === "webnovel-exemplars"
    )!;
    const exemplarLinks = validateCloudWritingMarkdownLinks(
      await cloudWritingBundleEntries(
        join(exemplars.source, "maomao-webnovel-exemplars")
      )
    );
    expect(exemplarLinks).toBe(13);
    const runtime = delivered.flatMap((delivery) => delivery.runtime);
    expect(runtime).toHaveLength(54);
    expect(runtime.length).toBeLessThan(ATTACHED_CONTEXT_MAX_ITEMS);
  });

  it("keeps the legacy shortdrama default identical and isolates all CLI suite outputs", async () => {
    expect(CLOUD_WRITING_SUITES).toEqual([
      "shortdrama",
      "webnovel-long",
      "webnovel-short",
      "webnovel-exemplars"
    ]);
    expect(cloudWritingSource).toBe(cloudWritingSourceForSuite("shortdrama"));
    const legacy = await packageCloudWritingSkills(
      join(root, "legacy-default")
    );
    const explicit = await packageCloudWritingSuite(
      "shortdrama",
      join(root, "explicit-shortdrama")
    );
    expect(explicit.sha256).toBe(legacy.sha256);
    const cli = await run(process.execPath, [
      resolve("tools/package-cloud-writing-skills.mjs"),
      "--suite",
      "all",
      join(root, "cli")
    ]);
    const results = JSON.parse(cli.stdout) as Array<{
      output: string;
      bundles: number;
      sha256: string;
    }>;
    expect(results.map((result) => result.bundles)).toEqual([5, 4, 3, 1]);
    expect(results[0]!.sha256).toBe(legacy.sha256);
    for (const result of results)
      expect(
        await jsonFile(join(result.output, "delivery-manifest.json"))
      ).toHaveProperty("bundles");
    const utc = await run(
      process.execPath,
      [
        resolve("tools/package-cloud-writing-skills.mjs"),
        "--suite",
        "webnovel-long",
        join(root, "utc")
      ],
      { env: { ...process.env, TZ: "UTC" } }
    );
    expect(JSON.parse(utc.stdout).sha256).toBe(delivered[0]!.result.sha256);
    expect(() => cloudWritingSourceForSuite("../invalid" as never)).toThrow(
      "Unknown"
    );
    await expect(
      packageCloudWritingSuite("webnovel-long", cloudWritingSource)
    ).rejects.toThrow("outside");
    // Cold Node/TypeScript CLI processes also run while other suites typecheck.
  }, 30_000);

  it("rejects invalid frontmatter, unresolved links, screenplay contamination, and mismatched team identity", async () => {
    const delivery = delivered[0]!;
    const item = delivery.receipt.bundles.find(
      (bundle) => bundle.purpose === "team"
    )!;
    const entries = await cloudWritingBundleEntries(
      join(delivery.source, item.skillId)
    );
    const changed = (filename: string, edit: (text: string) => string) =>
      entries.map((entry) =>
        entry.name === filename
          ? { ...entry, data: Buffer.from(edit(entry.data.toString("utf8"))) }
          : entry
      );
    for (const replacement of [
      "name: invalid-id",
      "description: ''",
      "description: [invalid yaml"
    ]) {
      const key = replacement.startsWith("name:") ? "name" : "description";
      await expect(
        validateCloudWritingBundle(
          "webnovel-long",
          item,
          changed("SKILL.md", (text) =>
            text.replace(new RegExp(`^${key}:.*$`, "mu"), replacement)
          ),
          delivery.receipt.teamReference
        )
      ).rejects.toThrow();
    }
    await expect(
      validateCloudWritingBundle(
        "webnovel-long",
        item,
        changed("SKILL.md", (text) => text + "\n[bad](references/missing.md)"),
        delivery.receipt.teamReference
      )
    ).rejects.toThrow("Unresolved");
    await expect(
      validateCloudWritingBundle(
        "webnovel-long",
        item,
        changed("agent-team.json", (text) =>
          text.replace(delivery.team!.profile.id, "different-team")
        ),
        delivery.receipt.teamReference
      )
    ).rejects.toThrow("identity");
    await expect(
      validateCloudWritingBundle(
        "webnovel-long",
        item,
        changed(
          "SKILL.md",
          (text) => text + "\n【AI剧正文交付契约（由共享源生成）】"
        ),
        delivery.receipt.teamReference
      )
    ).rejects.toThrow("AI-drama");
  });
});
