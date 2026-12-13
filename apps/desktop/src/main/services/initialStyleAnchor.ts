import { createHash } from "node:crypto";
import {
  InitialStyleAnchorCardSchema,
  InitialStyleAnchorSchema,
  type CloudSkillRuntimeSkill
} from "@maomaoxiezuo/contracts";

/** Narrow, authorized projection. Never return a whole reference card to Renderer. */
export function selectInitialStyleAnchor(
  skills: readonly CloudSkillRuntimeSkill[],
  input: { skillIds: readonly string[]; query: string }
) {
  const selected = new Set(input.skillIds);
  const query = input.query.toLowerCase();
  const candidates = skills
    .flatMap((skill) => {
      if (
        !selected.has(skill.skillId) ||
        !/^maomao-webnovel-(?:long|short)-prose$/u.test(skill.skillId) ||
        !skill.title.includes("references/initial-prose-anchors.md")
      )
        return [];
      const json =
        /<!-- maomao:initial-prose-anchors:start -->\s*```json\s*([\s\S]*?)\s*```\s*<!-- maomao:initial-prose-anchors:end -->/u.exec(
          skill.content
        )?.[1];
      if (!json) return [];
      try {
        const cards = InitialStyleAnchorCardSchema.array()
          .max(50)
          .parse(JSON.parse(json));
        return cards
          .filter(
            (card) =>
              createHash("sha256").update(card.excerpt).digest("hex") ===
              card.sha256
          )
          .map((card) => ({
            card,
            score: card.keywords.reduce(
              (sum, keyword) =>
                sum +
                (query.includes(keyword.toLowerCase()) ? keyword.length : 0),
              0
            )
          }));
      } catch {
        return [];
      }
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.card.id.localeCompare(b.card.id));
  const picked = candidates[0]?.card;
  if (!picked)
    throw new Error(
      "未找到匹配的真实文风片段。请在文风锚点中指定真实样章/已写章节，或更新云端样本后再写正文。"
    );
  const {
    keywords: _keywords,
    sourceSha256: _sourceSha256,
    ...anchor
  } = picked;
  return InitialStyleAnchorSchema.parse(anchor);
}
