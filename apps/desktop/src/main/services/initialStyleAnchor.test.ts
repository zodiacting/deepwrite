import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import {
  InitialStyleAnchorCardSchema,
  type CloudSkillRuntimeSkill
} from "@maomaoxiezuo/contracts";
import { selectInitialStyleAnchor } from "./initialStyleAnchor";
import { buildCloudSkillRuntime } from "./maomaoCloudSkillContent";
import {
  catalogItem,
  resolvedArchive
} from "./maomaoCloudWebnovelPackages.test-support";
import { cloudWritingBundleEntries } from "../../../../../tools/package-cloud-writing-skills.mjs";
import { createZip } from "../zip-writer";
import { unpackCloudSkill } from "./maomaoCloudSkillArchive";

const skillId = "maomao-webnovel-long-prose";
const content = await readFile(
  new URL(
    "../../../../../resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/references/initial-prose-anchors.md",
    import.meta.url
  ),
  "utf8"
);
const skill: CloudSkillRuntimeSkill = {
  id: `cloud:${skillId}:ref:fixture`,
  skillId,
  version: "1.8.3",
  title: "references/initial-prose-anchors.md",
  description: "private corpus",
  content,
  source: "attached-skill",
  kind: "other"
};
const input = (query: string) => ({ skillIds: [skillId], query });

it("checks every authentic passage and projects only one matching source", () => {
  const json = /```json\n([\s\S]*?)\n```/u.exec(content)![1]!;
  const cards = InitialStyleAnchorCardSchema.array().parse(JSON.parse(json));
  expect(cards).toHaveLength(10);
  for (const card of cards) {
    expect(createHash("sha256").update(card.excerpt).digest("hex")).toBe(
      card.sha256
    );
    expect(card.excerpt).not.toContain("\\r\\n");
    expect(card.excerpt.length).toBeGreaterThan(1000);
  }
  const selected = selectInitialStyleAnchor(
    [skill],
    input("历史 history_prodigal")
  );
  expect(selected.title).toBe("天下道德倒退三百年，关我什么事");
  expect(selected.chapter).toContain("第1章");
  expect(Object.keys(selected).sort()).toEqual(
    ["id", "title", "author", "chapter", "sourceId", "sha256", "excerpt"].sort()
  );
  expect(JSON.stringify(selected)).not.toContain("罪名不朽");
});
it.each([
  ["古代言情 边关 种田", "farming"],
  ["悬疑 国运 suspense_guoyun", "guoyun"],
  ["末世 romance_apocalypse", "apocalypse-romance"],
  ["都市 玄学 metaphysics", "metaphysics"],
  ["玄幻 修仙 xianxia", "fantasy"],
  ["都市高武 gaowu", "gaowu"]
])("routes %s without choosing an unrelated default", (query, id) => {
  expect(selectInitialStyleAnchor([skill], input(query!)).id).toBe(id);
});
it("rejects unselected, damaged, missing and unmatched resources", () => {
  expect(() =>
    selectInitialStyleAnchor([skill], { ...input("历史"), skillIds: [] })
  ).toThrow("未找到");
  for (const query of ["科幻太空硬核", "家庭世情现实", "穿越", "都市"])
    expect(() => selectInitialStyleAnchor([skill], input(query))).toThrow(
      "未找到"
    );
  expect(() =>
    selectInitialStyleAnchor(
      [{ ...skill, content: content.replace("陛下广召", "原文损坏") }],
      input("history_prodigal")
    )
  ).toThrow("未找到");
  expect(() => selectInitialStyleAnchor([], input("历史"))).toThrow("未找到");
});

it("keeps the selected passage intact through the real package/archive/runtime pipeline", async () => {
  const root = new URL(
    "../../../../../resources/cloud-writing/webnovel-long/maomao-webnovel-long-prose/",
    import.meta.url
  ).pathname;
  const entries = await cloudWritingBundleEntries(root);
  const bytes = createZip(entries);
  const item = catalogItem(skillId, "Fixture prose", "1.8.3");
  const resolved = resolvedArchive(
    item,
    bytes,
    entries.map((entry) => entry.name)
  );
  const bundle = await unpackCloudSkill(resolved, bytes);
  const runtime = buildCloudSkillRuntime(item, resolved, bundle);
  expect(selectInitialStyleAnchor(runtime, input("历史"))).toEqual(
    selectInitialStyleAnchor([skill], input("历史"))
  );
});
