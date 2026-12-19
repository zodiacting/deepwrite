import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  upsertInitialStyleReference,
  InitialStyleAnchorResultSchema,
  type WorkspaceRuntimeContext,
  initialStyleAnchorFromAgentsMd,
  InitialStyleAnchorCardSchema,
  type CloudSkillRuntimeSkill
} from "@maomaoxiezuo/contracts";
import {
  selectInitialStyleAnchor,
  withPrivateStyleAnchor,
  privateAnchorFile
} from "./initialStyleAnchor";
import { buildCloudSkillRuntime } from "./maomaoCloudSkillContent";
import {
  catalogItem,
  resolvedArchive
} from "./maomaoCloudWebnovelPackages.test-support";
import { cloudWritingBundleEntries } from "../../../../../tools/package-cloud-writing-skills.mjs";
import { createZip } from "../zip-writer";
import { unpackCloudSkill } from "./maomaoCloudSkillArchive";

const contentRoot = new URL(
  "../../../../../resources/cloud-writing/",
  import.meta.url
);
const readAnchorFiles = async (workspace: "long" | "short") => {
  const skillDir =
    workspace === "long"
      ? "webnovel-long/maomao-webnovel-long-prose"
      : "webnovel-short/maomao-webnovel-short-prose";
  const refs = new URL(`${skillDir}/references/`, contentRoot);
  const names = (await readdir(refs))
    .filter((name) =>
      /^(?:ranking-\d+-)?initial-prose-anchors\.md$/u.test(name)
    )
    .sort();
  return Promise.all(
    names.map(async (name) => ({
      name: `references/${name}`,
      content: await readFile(new URL(name, refs), "utf8")
    }))
  );
};
const skillId = "maomao-webnovel-long-prose";
const anchorFiles = await readAnchorFiles("long");
const skills: CloudSkillRuntimeSkill[] = anchorFiles.map(
  ({ name, content }) => ({
    id: `cloud:${skillId}:ref:${name}`,
    skillId,
    version: "1.8.8",
    title: name,
    description: "private runtime prose anchors",
    content,
    source: "attached-skill",
    kind: "other"
  })
);
const input = (query: string) => ({ skillIds: [skillId], query });
const cards = anchorFiles.flatMap(({ content }) => {
  const json =
    /<!-- maomao:initial-prose-anchors:start -->\s*```json\s*([\s\S]*?)\s*```\s*<!-- maomao:initial-prose-anchors:end -->/u.exec(
      content
    )?.[1];
  return json
    ? InitialStyleAnchorCardSchema.array().max(50).parse(JSON.parse(json))
    : [];
});

it("checks all 150 authorized passages, hashes and short screenshot excerpts", () => {
  expect(cards).toHaveLength(150);
  expect(cards.filter((card) => card.id.startsWith("rank-")).length).toBe(140);
  for (const card of cards) {
    expect(createHash("sha256").update(card.excerpt).digest("hex")).toBe(
      card.sha256
    );
    expect(card.excerpt).not.toContain("\\r\\n");
    expect(card.excerpt.length).toBeGreaterThanOrEqual(75);
    expect(card.excerpt.length).toBeLessThanOrEqual(1500);
    if (card.id.startsWith("rank-")) {
      expect(card.excerpt.length).toBeLessThanOrEqual(500);
      expect(card.sourceSha256).toMatch(/^[a-f0-9]{64}$/u);
    }
  }
});
it("projects one matching selected anchor and never exposes the private catalog", () => {
  const selected = selectInitialStyleAnchor(skills, input("历史古代"));
  expect(selected.id).toMatch(/^rank-/u);
  expect(Object.keys(selected).sort()).toEqual(
    ["id", "title", "author", "chapter", "sourceId", "sha256", "excerpt"].sort()
  );
  expect(JSON.stringify(selected)).not.toContain("sourceSha256");
  expect(selected.excerpt).toBeTruthy();
});
it.each([
  ["东方仙侠 修仙", "东方仙侠"],
  ["游戏体育 公路求生", "游戏体育"],
  ["科幻末世 丧尸", "科幻末世"],
  ["古代言情 宫斗", "古代言情"],
  ["都市种田 年代", "都市种田"],
  ["悬疑推理 探案", "悬疑推理"]
])("routes %s to an authorized matching sample", (query, genre) => {
  const picked = selectInitialStyleAnchor(skills, input(query!));
  expect(
    cards
      .find((card) => card.id === picked.id)
      ?.keywords.some(
        (keyword) => keyword === genre || query!.includes(keyword)
      )
  ).toBe(true);
});
it("rejects unselected, damaged, missing and unmatched resources", () => {
  expect(() =>
    selectInitialStyleAnchor(skills, { ...input("历史古代"), skillIds: [] })
  ).toThrow("未找到");
  expect(() => selectInitialStyleAnchor(skills, input("硬核太空歌剧"))).toThrow(
    "未找到"
  );
  expect(() =>
    selectInitialStyleAnchor(
      [
        {
          ...skills.find((skill) => skill.title.includes("ranking-01"))!,
          content: skills
            .find((skill) => skill.title.includes("ranking-01"))!
            .content.replace(/("excerpt": ")[^"]/gu, "$1损")
        }
      ],
      input("东方仙侠")
    )
  ).toThrow("未找到");
});

it.each(["long", "short"] as const)(
  "keeps private anchors inside the real %s package/archive/runtime pipeline",
  async (workspace) => {
    const base =
      workspace === "long"
        ? "webnovel-long/maomao-webnovel-long-prose"
        : "webnovel-short/maomao-webnovel-short-prose";
    const root = new URL(`${base}/`, contentRoot).pathname;
    const entries = await cloudWritingBundleEntries(root);
    const bytes = createZip(entries);
    const id = `maomao-webnovel-${workspace}-prose`;
    const version = workspace === "long" ? "1.8.7" : "1.7.7";
    const item = catalogItem(id, "Fixture prose", version);
    const resolved = resolvedArchive(
      item,
      bytes,
      entries.map((entry) => entry.name)
    );
    const bundle = await unpackCloudSkill(resolved, bytes);
    const runtime = buildCloudSkillRuntime(item, resolved, bundle);
    expect(
      runtime.some((skill) =>
        skill.content.includes("maomao:initial-prose-anchors:start")
      )
    ).toBe(false);
    expect(runtime.some((skill) => privateAnchorFile.test(skill.title))).toBe(
      false
    );
    const resources = bundle.resources.map(({ name, content }) => ({
      title: name,
      content,
      skillId: id
    }));
    const genres = new Set(
      cards.filter((c) => c.id.startsWith("rank-")).map((c) => c.keywords[0]!)
    );
    expect(genres.size).toBe(34);
    for (const genre of genres) {
      const picked = selectInitialStyleAnchor(resources, {
        skillIds: [id],
        query: genre
      });
      expect(cards.find((card) => card.id === picked.id)?.keywords[0]).toBe(
        genre
      );
    }
    const sample = selectInitialStyleAnchor(resources, {
      skillIds: [id],
      query: "游戏体育"
    });
    expect(InitialStyleAnchorResultSchema.safeParse(sample).success).toBe(
      false
    );
    const saved = upsertInitialStyleReference("# Rules", sample.sha256);
    if (!saved.ok) throw Error("fixture");
    const key = workspace === "long" ? "longWorkspace" : "shortWorkspace";
    const context = {
      [key]: { agentsMd: saved.content }
    } as WorkspaceRuntimeContext;
    const result = await withPrivateStyleAnchor(
      context,
      async (kind, sha256) => {
        expect(kind).toBe(workspace);
        return selectInitialStyleAnchor(resources, { skillIds: [id], sha256 });
      }
    );
    expect(context[key]?.agentsMd).toBe(saved.content);
    expect(saved.content).not.toContain(sample.excerpt);
    expect(JSON.stringify(result)).not.toContain(sample.sourceId);
    expect(
      initialStyleAnchorFromAgentsMd(result![key]!.agentsMd!)?.excerpt
    ).toBe(sample.excerpt);
    await expect(
      withPrivateStyleAnchor(context, async () => {
        throw Error("HTTP 403");
      })
    ).rejects.toThrow("403");
  }
);
