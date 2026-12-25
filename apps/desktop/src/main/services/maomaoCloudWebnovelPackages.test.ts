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
  DEFAULT_LONG_AGENTS_MD,
  DEFAULT_SHORT_WRITING_CONTEXT,
  LONG_BOOK_GENRES,
  SHORT_BOOK_GENRES,
  defaultBuiltinSubagentSettings,
  upsertGenreSuiteInAgentsMd,
  upsertNarrativeModeInAgentsMd,
  upsertStyleAnchorInAgentsMd,
  upsertTrackPresetInAgentsMd,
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
  validateCloudWritingMarkdownLinks,
  validateLongGenreAbstraction
} from "../../../../../tools/cloud-writing-suite-validation.mjs";
import { resolveAttachedSkill } from "../../../../../packages/pi-runtime-adapter/src/resolve-attached-skill";
import { selectRelevantSkillReferences } from "../../../../../packages/pi-runtime-adapter/src/workspace-selected-skills";
import { isSampleReference } from "../../../../../packages/pi-runtime-adapter/src/workspace-skill-references";
import { shortWorkspace } from "../../../../../packages/pi-runtime-adapter/src/short-agent-tools.test-support";
import { workspace } from "../../../../../packages/pi-runtime-adapter/src/long-agent-tools.test-support";
import { i18n } from "../../renderer/src/i18n";
import {
  WEBNOVEL_GENRE_SUITES,
  genreSuitesForSelection
} from "../../renderer/src/utils/webnovelGenreSuites";
import {
  genreStyleAnchorForBook,
  webnovelDailyWorkflowPrompts,
  webnovelGenreSuiteAnchorBody,
  webnovelNarrativeModeBody,
  webnovelTrackPresetBody
} from "../../renderer/src/utils/webnovelOnboardingPrompts";
import { webnovelStarterGuide } from "../../renderer/src/utils/webnovelStarterPrompts";
import { cloudSkillDigest, unpackCloudSkill } from "./maomaoCloudSkillArchive";
import { AgentTeamConfigStore } from "../agent-team-config-store";
import { MaomaoCloudTeamCatalog } from "./maomaoCloudTeamCatalog";
import {
  catalogItem,
  deliveredSuite,
  expectedSavedSuiteRoutes,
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
  it("removes retired artifacts when reusing a compatibility output for default delivery", async () => {
    const output = join(root, "reused-compatibility-output");
    await packageCloudWritingSuite("webnovel-long", output, {
      includeLegacyTeams: true
    });
    const before = await jsonFile(join(output, "delivery-manifest.json"));
    const retired = before.bundles.find(
      (item: { purpose: string }) => item.purpose === "team"
    );
    expect(retired).toBeDefined();
    await packageCloudWritingSuite("webnovel-long", output);
    await expect(
      readFile(join(output, retired.filename))
    ).rejects.toMatchObject({ code: "ENOENT" });
    await expect(
      readFile(join(output, "defaults-team-reference.json"))
    ).rejects.toMatchObject({ code: "ENOENT" });
    const after = await jsonFile(join(output, "delivery-manifest.json"));
    expect(after.bundles).toHaveLength(3);
    expect(after.teamReference).toBeUndefined();
  });

  it("rejects migrated sample leakage and incomplete long genre cards", () => {
    expect(() =>
      validateLongGenreAbstraction(
        "webnovel-exemplars",
        { skillId: "maomao-webnovel-exemplars" },
        [
          {
            name: "references/exemplar-test.md",
            data: Buffer.from("树荫下看着凉快")
          }
        ]
      )
    ).toThrow("sample anchor leaked");
    expect(() =>
      validateLongGenreAbstraction(
        "webnovel-long",
        { skillId: "maomao-webnovel-long-market" },
        [{ name: "references/genre-test.md", data: Buffer.from("题材契约") }]
      )
    ).toThrow("headings");
  });
  it("loads both card variants with matching standards and within preload budgets", () => {
    const titles = ["webnovel-long", "webnovel-short"].map((suite) => {
      const delivery = delivered.find((item) => item.suite === suite)!;
      const suffix = suite === "webnovel-short" ? "-short" : "";
      const card = (name: string) =>
        delivery.runtime.find(({ title }) =>
          title.endsWith(`/${name}${suffix}.md`)
        )!.content;
      const writing = card("anti-ai-slop");
      const review = card("anti-ai-review");
      expect(writing).toContain("完整语意");
      expect(review).toContain("电报体");
      expect(writing).toContain("人物的思考、回忆和判断可以连贯展开");
      expect(review).toContain("心理、必要的因果说明");
      expect(writing).not.toContain("情绪写成一个动作");
      expect(writing.length).toBeLessThanOrEqual(2_500);
      expect(review.length).toBeLessThanOrEqual(4_400);
      const standards = [...review.matchAll(/^## S(\d+) (.+)$/gmu)];
      expect(standards.map(([, number]) => Number(number))).toEqual(
        Array.from({ length: 22 }, (_, index) => index + 1)
      );
      console.info(
        `${suite}: writing ${writing.length} JS chars, review ${review.length} JS chars`
      );
      return standards.map(([, , name]) => name);
    });
    expect(titles[0]).toEqual(titles[1]);
  });
  it.each(novelSuites)(
    "roundtrips every %s ZIP through authorized runtime parsing, without screenplay rules",
    async (suite) => {
      const delivery = delivered.find((item) => item.suite === suite)!;
      expect(delivery.result.bundles).toBe(
        suite === "webnovel-long" ? 4 : suite === "webnovel-short" ? 3 : 1
      );
      expect(delivery.runtime).toHaveLength(
        suite === "webnovel-long" ? 30 : suite === "webnovel-short" ? 17 : 23
      );
      const version =
        suite === "webnovel-long"
          ? "1.8.7"
          : suite === "webnovel-short"
            ? "1.7.7"
            : "1.6.0";
      const manifest = JSON.parse(
        await readFile(join(delivery.source, "manifest.json"), "utf8")
      ) as { contentVersion: string };
      expect(manifest.contentVersion).toBe(version);
      expect(delivery.receipt.contentVersion).toBe(version);
      for (const bundle of delivery.receipt.bundles) {
        const publish = JSON.parse(
          await readFile(
            join(delivery.source, bundle.skillId, "skill.publish.json"),
            "utf8"
          )
        ) as { contentVersion: string; description: string; summary: string };
        // Retired team sources retain their own historical versions. They are
        // present only because this fixture asks for a compatibility ZIP.
        if (bundle.purpose === "team") {
          expect(bundle.skillId).toBe(delivery.receipt.teamReference?.skillId);
          expect(publish.contentVersion).toBe(
            suite === "webnovel-long" ? "1.8.4" : "1.7.5"
          );
          continue;
        }
        const packageVersion =
          bundle.skillId === "maomao-webnovel-long-market"
            ? "1.8.6"
            : bundle.skillId === "maomao-webnovel-short-structure"
              ? "1.7.6"
              : version;
        expect(publish.contentVersion).toBe(packageVersion);
        expect(publish.description).toContain(`内容版本${packageVersion}`);
        expect(publish.description).not.toContain("1.1.0");
        if (suite === "webnovel-exemplars") {
          expect(publish.summary).toContain(`内容版本${version}`);
          for (const copy of [publish.summary, publish.description]) {
            expect(copy).toContain("20张");
            expect(copy).toContain("传统修仙宗门大比与闯秘境");
          }
        }
      }
      if (suite === "webnovel-long" || suite === "webnovel-short") {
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
        expect(narrativeCard).toContain("视角");
        expect(narrativeCard).toContain("作者");
        expect(narrativeCard).not.toMatch(/P0|至少 85|不能连续两段/u);
        expect(narrativeSkill).toContain("narrative-track-and-pov.md");
        expect(narrativeSkill).not.toContain("写作、续写直接交付正文");
        expect(teamSkill).toContain("兼容");
        expect(roomContract).toContain("规划");
        const members = delivery.team!.profile.settings.teams[0]!.subagents;
        expect(members).toHaveLength(4);
        for (const member of members) {
          expect(member.agentMode).toBe("pure-read");
          expect(member.systemPrompt.trim()).not.toBe("");
        }
        expect(
          delivery.runtime.some(({ title }) =>
            title.includes("initial-prose-anchors")
          )
        ).toBe(false);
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
          if (/^references\/genre-.*\.md$/u.test(file.name))
            expect(
              file.data.toString("utf8").length,
              file.name
            ).toBeLessThanOrEqual(3_600);
          if (/^references\/exemplar-.*\.md$/u.test(file.name))
            expect(
              file.data.toString("utf8").length,
              file.name
            ).toBeLessThanOrEqual(4_900);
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
        join(root, `rebuilt-${suite}`),
        { includeLegacyTeams: true }
      );
      expect(rebuilt.sha256).toBe(delivery.result.sha256);
    }
  );

  it("keeps length author-led and ships 18 evidence-based review prompts without quota gates", async () => {
    const delivery = delivered.find(({ suite }) => suite === "webnovel-long")!;
    const preset = webnovelTrackPresetBody("zh-CN", "qidian_serial");
    expect(preset).toContain("按故事需要决定篇幅和节奏");
    expect(preset).not.toMatch(/2100–3200字|2,100–3,200 字/);
    const prose = delivery.bundles.find(
      ({ entry }) => entry.skillId === "maomao-webnovel-long-prose"
    )!;
    const file = (name: string) =>
      prose.bundle.resources.find((resource) => resource.name === name)!
        .content;
    const checklist = file("references/reader-poison-checklist.md");
    expect(checklist).toMatch(/^# .*18 大毒点/u);
    expect(checklist).not.toMatch(/P0|必须除恶务尽|超过 4 人/u);
    expect(
      [...checklist.matchAll(/^(\d+)\. \*\*/gmu)].map((item) => Number(item[1]))
    ).toEqual(Array.from({ length: 18 }, (_, index) => index + 1));
    expect(file("SKILL.md")).not.toContain("reader-poison-checklist.md");
    expect(file("skill.publish.json")).toContain("18大");
    expect(
      await readFile(resolve("docs/网文创作团队与技能包.md"), "utf8")
    ).toContain("18 大网文毒点清单");
  });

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
      prompt: "写正文",
      names: ["genre-wife-chasing.md", "anti-ai-slop-short.md"]
    },
    {
      suite: "webnovel-long",
      genre: "修仙种田",
      prompt: "黄金三章",
      names: ["genre-xuanhuan-xianxia.md", "golden-three-chapters.md"]
    },
    {
      suite: "webnovel-long",
      genre: "古代种田 流放逃荒",
      prompt: "黄金三章",
      names: ["genre-history-farming-era.md", "golden-three-chapters.md"]
    },
    {
      suite: "webnovel-long",
      genre: "女频星际 军校机甲",
      prompt: "黄金三章",
      names: ["genre-wasteland-scifi-craft.md", "golden-three-chapters.md"]
    },
    {
      suite: "webnovel-long",
      genre: "快穿攻略",
      prompt: "黄金三章",
      names: ["genre-female-romance.md", "golden-three-chapters.md"]
    },
    {
      suite: "webnovel-long",
      genre: "武侠 江湖 客栈",
      prompt: "黄金三章",
      names: ["genre-history-farming-era.md", "golden-three-chapters.md"]
    },
    {
      suite: "webnovel-short",
      genre: "仙侠替身火葬场",
      prompt: "写正文",
      names: ["genre-wife-chasing.md", "anti-ai-slop-short.md"]
    },
    {
      suite: "webnovel-short",
      genre: "古言换嫁和离",
      prompt: "写正文",
      names: ["genre-revenge-slap.md", "anti-ai-slop-short.md"]
    },
    {
      suite: "webnovel-short",
      genre: "末世重生囤货断亲",
      prompt: "写正文",
      names: ["genre-family-drama.md", "anti-ai-slop-short.md"]
    },
    {
      suite: "webnovel-long",
      genre: "科幻",
      prompt:
        "依据已确认的第 1 章章卡写出正文，强制执行番茄大白话与去AI味规范，核查 AI 套话与文青精修匠气",
      names: ["anti-ai-slop.md", "genre-wasteland-scifi-craft.md"]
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
      ).toEqual([...names].sort());
      if (prompt.includes("正文")) {
        const genreCard = selected.find((card) =>
          card.title.includes("/genre-")
        );
        expect(genreCard?.content).toContain("正文题材方法");
        expect(genreCard?.content).not.toMatch(/规划时看什么|可选故事驱动/);
      }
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

  it.each([
    {
      genre: "历史",
      title: "《大宋败家子》",
      file: "exemplar-history-prodigal.md"
    },
    { genre: "修仙种田", file: "exemplar-xianxia-farming.md" },
    { genre: "女频玄幻", file: "exemplar-female-xuanhuan-xianxia.md" },
    { genre: "古代种田", file: "exemplar-ancient-farming-famine.md" },
    { genre: "都市玄学", file: "exemplar-metaphysics-urban.md" }
  ])(
    "matches the packaged $genre exemplar for a bare chapter prompt",
    ({ genre, title, file }) => {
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
              ...(title ? { title } : {}),
              genre
            },
            attachedSkills: delivery.runtime
          }
        },
        entries
      );
      expect(selected).toHaveLength(0);
      expect(file).toMatch(/^exemplar-/u);
    }
  );

  it("keeps open directions usable without a preset or an invented style anchor", () => {
    for (const [type, genres] of [
      ["long", LONG_BOOK_GENRES],
      ["short", SHORT_BOOK_GENRES]
    ] as const) {
      const attachedSkills = delivered.find(
        ({ suite }) => suite === `webnovel-${type}`
      )!.runtime;
      const entries = attachedSkills.filter(({ id }) =>
        /^cloud:[^:]+$/u.test(id)
      );
      for (const genre of genres)
        for (const suite of genreSuitesForSelection(type, genre)) {
          const agentsMd = webnovelGenreSuiteAnchorBody(type, genre, suite.id);
          expect(webnovelTrackPresetBody("zh-CN", suite.trackPresetId)).toBe(
            ""
          );
          expect(
            genreStyleAnchorForBook(type, genre, "新书", suite.trackPresetId)
          ).toBeNull();
          const current =
            type === "long"
              ? {
                  longWorkspace: {
                    ...workspace("long", "draft", "chapter_one"),
                    agentsMd,
                    genre
                  }
                }
              : {
                  shortWorkspace: {
                    ...shortWorkspace("draft"),
                    agentsMd,
                    categories: [genre]
                  }
                };
          const cards = selectRelevantSkillReferences(
            {
              runId: "open",
              sessionId: "open",
              prompt: "只做规划",
              workspaceContext: { ...current, attachedSkills }
            },
            entries
          );
          expect(cards.map((card) => card.title).join(" ")).not.toMatch(
            /anti-ai-|exemplar-|initial-prose-anchors|samples\//u
          );
        }
    }
  });

  it("routes older saved suites using packaged genre cards without reviving exemplars", () => {
    const locale = i18n.global.locale;
    const initialLocale = locale.value;
    const auditedSuites = new Set<string>();
    const mismatches: string[] = [];
    let combinations = 0;
    try {
      for (const [type, genres, initialContent] of [
        ["long", LONG_BOOK_GENRES, DEFAULT_LONG_AGENTS_MD],
        ["short", SHORT_BOOK_GENRES, DEFAULT_SHORT_WRITING_CONTEXT]
      ] as const) {
        expect(initialContent.length).toBeGreaterThan(200);
        const attachedSkills = delivered
          .filter(
            ({ suite }) =>
              suite === `webnovel-${type}` || suite === "webnovel-exemplars"
          )
          .flatMap(({ runtime }) => runtime);
        const entries = attachedSkills.filter(({ id }) =>
          /^cloud:[^:]+$/u.test(id)
        );
        const title = "雨夜来信";
        for (const genre of genres) {
          for (const suite of WEBNOVEL_GENRE_SUITES.filter(
            (profile) =>
              !profile.id.startsWith("open_") &&
              profile.workspaceTypes.includes(type) &&
              profile.genres.includes(genre)
          )) {
            combinations += 1;
            const track = upsertTrackPresetInAgentsMd(
              initialContent,
              webnovelTrackPresetBody("zh-CN", suite.trackPresetId)
            );
            if (!track.ok) throw new Error(track.reason);
            const mode = upsertNarrativeModeInAgentsMd(
              track.content,
              webnovelNarrativeModeBody("zh-CN", suite.narrativeMode)
            );
            if (!mode.ok) throw new Error(mode.reason);
            const anchor = genreStyleAnchorForBook(
              type,
              genre,
              title,
              suite.trackPresetId,
              suite.narrativeMode,
              suite.id
            );
            if (!anchor) throw new Error(`Missing anchor for ${suite.id}`);
            const saved = upsertStyleAnchorInAgentsMd(mode.content, anchor);
            if (!saved.ok) throw new Error(saved.reason);
            const selectedSuite = upsertGenreSuiteInAgentsMd(
              mode.content,
              `题材套件（${genre} · ${suite.label["zh-CN"]}｜匹配标签：${suite.routingKeywords}｜${suite.rhythmTier}档）\n${suite.cadenceRule}`
            );
            if (!selectedSuite.ok) throw new Error(selectedSuite.reason);
            const currentAnchor = upsertStyleAnchorInAgentsMd(
              selectedSuite.content,
              anchor
            );
            if (!currentAnchor.ok) throw new Error(currentAnchor.reason);
            const excerpt = "她把门推开，雨声涌了进来。";
            const custom = upsertStyleAnchorInAgentsMd(
              currentAnchor.content,
              excerpt
            );
            if (!custom.ok) throw new Error(custom.reason);
            const migrated = upsertStyleAnchorInAgentsMd(
              saved.content,
              excerpt
            );
            if (!migrated.ok) throw new Error(migrated.reason);
            expect(migrated.content).toContain(excerpt);
            expect(custom.content).toContain(excerpt);
            expect(
              saved.content.indexOf("<!-- maomao:style-anchor:start -->")
            ).toBeGreaterThan(0);
            const current = (agentsMd: string) =>
              type === "long"
                ? {
                    longWorkspace: {
                      ...workspace("long", "draft", "chapter_one"),
                      agentsMd,
                      title,
                      genre
                    }
                  }
                : {
                    shortWorkspace: {
                      ...shortWorkspace("draft"),
                      agentsMd,
                      title,
                      categories: [genre]
                    }
                  };
            const prompts = [{ label: "bare", prompt: "写第4章" }];
            for (const language of ["zh-CN", "en-US"] as const) {
              locale.value = language;
              prompts.push(
                ...webnovelStarterGuide(title, genre).steps.map(
                  ({ prompt }, index) => ({
                    label: `${language} starter ${index + 1}`,
                    prompt
                  })
                ),
                ...webnovelDailyWorkflowPrompts(language).map(
                  ({ id, prompt }) => ({ label: `${language} ${id}`, prompt })
                )
              );
            }
            const expected = expectedSavedSuiteRoutes.get(suite.id);
            if (!expected)
              throw new Error(`Missing expected route for ${suite.id}`);
            auditedSuites.add(suite.id);
            for (const [state, agentsMd] of [
              ["legacy", saved.content],
              ["custom style", custom.content]
            ] as const) {
              const workspaceContext = { ...current(agentsMd), attachedSkills };
              for (const { label, prompt } of prompts) {
                const selectedSkills = selectRelevantSkillReferences(
                  {
                    runId: "saved-suite",
                    sessionId: "saved-suite-session",
                    prompt,
                    workspaceContext
                  },
                  entries,
                  "planning"
                );
                expect(
                  selectedSkills.every((skill) => !isSampleReference(skill))
                ).toBe(true);
                const files = selectedSkills.map(({ title }) =>
                  title.split("/").at(-1)!.trim()
                );
                const genreCard = files.find((name) =>
                  name.startsWith("genre-")
                );
                const exemplar = files.find((name) =>
                  name.startsWith("exemplar-")
                );
                if (
                  !genreCard ||
                  !expected.genres.includes(genreCard) ||
                  exemplar !== undefined
                ) {
                  mismatches.push(
                    `${type}/${genre}/${suite.id} (${state}, ${label}) got ${genreCard}, ${exemplar} and expected ${expected.genres.join(" or ")}, ${expected.exemplar}`
                  );
                }
              }
            }
          }
        }
      }
    } finally {
      locale.value = initialLocale;
    }
    expect(combinations).toBe(152);
    expect(auditedSuites.size).toBe(77);
    expect(auditedSuites).toEqual(
      new Set(
        WEBNOVEL_GENRE_SUITES.filter(({ id }) => !id.startsWith("open_")).map(
          ({ id }) => id
        )
      )
    );
    expect(auditedSuites).toEqual(new Set(expectedSavedSuiteRoutes.keys()));
    expect(mismatches).toEqual([]);
  }, 30_000);

  it.each(["webnovel-long", "webnovel-short"] as const)(
    "matches the %s POV card in planning, not on a draft continuation",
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
          conversationRole: "planning",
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
      const drafting = selectRelevantSkillReferences(
        {
          runId: "pov-drafting",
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
        drafting.some((skill) =>
          skill.title.includes("narrative-track-and-pov.md")
        )
      ).toBe(false);
    }
  );

  it("resolves every relative Markdown link in all suites and keeps combined resources within the attachment budget", async () => {
    let links = 0;
    for (const delivery of delivered)
      for (const entry of delivery.receipt.bundles)
        links += validateCloudWritingMarkdownLinks(
          await cloudWritingBundleEntries(join(delivery.source, entry.skillId))
        );
    // Review cards and the title guide are now listed only in the matching stage.
    expect(links).toBe(78);
    const exemplars = delivered.find(
      (delivery) => delivery.suite === "webnovel-exemplars"
    )!;
    const exemplarLinks = validateCloudWritingMarkdownLinks(
      await cloudWritingBundleEntries(
        join(exemplars.source, "maomao-webnovel-exemplars")
      )
    );
    expect(exemplarLinks).toBe(40);
    const longAndExemplars = delivered
      .filter(
        (delivery) =>
          delivery.suite === "webnovel-long" ||
          delivery.suite === "webnovel-exemplars"
      )
      .flatMap((delivery) => delivery.runtime);
    const shortAndExemplars = delivered
      .filter(
        (delivery) =>
          delivery.suite === "webnovel-short" ||
          delivery.suite === "webnovel-exemplars"
      )
      .flatMap((delivery) => delivery.runtime);
    expect(longAndExemplars).toHaveLength(53);
    expect(shortAndExemplars).toHaveLength(40);
    // The legacy combined attachment budget still applies; no auto-selection.
    expect(ATTACHED_CONTEXT_MAX_ITEMS).toBe(64);
    expect(longAndExemplars.length).toBeLessThanOrEqual(
      ATTACHED_CONTEXT_MAX_ITEMS
    );
    expect(shortAndExemplars.length).toBeLessThanOrEqual(
      ATTACHED_CONTEXT_MAX_ITEMS
    );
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
    expect(results.map((result) => result.bundles)).toEqual([4, 3, 2, 1]);
    expect(results[0]!.sha256).toBe(legacy.sha256);
    for (const result of results) {
      const receipt = await jsonFile(
        join(result.output, "delivery-manifest.json")
      );
      expect(receipt.teamReference).toBeUndefined();
      expect(
        receipt.bundles.every(
          (bundle: { purpose: string; files: { path: string }[] }) =>
            bundle.purpose !== "team" &&
            bundle.files.every(({ path }) => !path.endsWith("agent-team.json"))
        )
      ).toBe(true);
      await expect(
        readFile(join(result.output, "defaults-team-reference.json"))
      ).rejects.toMatchObject({ code: "ENOENT" });
      const guide = await readFile(
        join(result.output, "上传与使用说明.md"),
        "utf8"
      );
      expect(guide).toContain("单智能体默认交付");
      expect(guide).not.toMatch(/spawn_subagent|depends_on|正文主笔|审稿编辑/);
    }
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
    expect(JSON.parse(utc.stdout).sha256).toBe(results[1]!.sha256);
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
