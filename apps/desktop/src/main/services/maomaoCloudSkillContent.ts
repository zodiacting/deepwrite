import {
  CLOUD_SKILL_REFERENCE_DIRECTORY,
  CloudSkillRuntimeSkillSchema,
  type CloudSkillCatalogItem,
  type CloudSkillResolveResult,
  type CloudSkillRuntimeSkill
} from "@maomaoxiezuo/contracts";
import { privateAnchorFile } from "./initialStyleAnchor";
import { createHash } from "node:crypto";
import type { CloudSkillBundle } from "./maomaoCloudSkillArchive";

/** Keep large instructions and references available through existing load_skill. */
export function buildCloudSkillRuntime(
  item: CloudSkillCatalogItem,
  resolved: CloudSkillResolveResult,
  bundle: CloudSkillBundle
): CloudSkillRuntimeSkill[] {
  const skills: CloudSkillRuntimeSkill[] = [];
  for (const [index, resource] of bundle.resources
    .filter(
      (resource) =>
        !privateAnchorFile.test(resource.name) &&
        !["agent-team.json", "defaults.json", "skill.publish.json"].includes(
          resource.name
        ) &&
        !/^LICENSE-[^/]+\.txt$/u.test(resource.name)
    )
    .entries()) {
    const referenceTitle =
      index && resource.name.startsWith("references/")
        ? /^#\s+(.+)$/mu.exec(resource.content)?.[1]?.trim()
        : undefined;
    const chunks: string[] = [];
    let remaining = resource.content;
    do {
      let end = Math.min(remaining.length, 90_000);
      if (end < remaining.length) {
        const newline = remaining.lastIndexOf("\n", end);
        if (newline > end / 2) end = newline + 1;
        else if (/^[\uDC00-\uDFFF]$/u.test(remaining[end]!)) end -= 1;
      }
      chunks.push(remaining.slice(0, end));
      remaining = remaining.slice(end);
    } while (remaining);
    const prefix =
      index === 0
        ? `cloud:${item.skillId}`
        : `cloud:${item.skillId}:ref:${createHash("sha256").update(resource.name).digest("hex").slice(0, 12)}`;
    const ids = chunks.map((_, part) =>
      part === 0 ? prefix : `${prefix}:part-${part + 1}`
    );
    for (const [part, content] of chunks.entries()) {
      const note =
        chunks.length > 1
          ? `\n\n【此文件分为 ${chunks.length} 段，当前第 ${part + 1} 段。通过 load_skill 按 ID 读取其余段：${ids.filter((_, i) => i !== part).join("、")}】`
          : "";
      skills.push(
        CloudSkillRuntimeSkillSchema.parse({
          id: ids[part],
          skillId: item.skillId,
          version: resolved.resolvedVersion,
          title:
            `云端技能 · ${item.name}${index ? ` / ${resource.name}` : ""}${part ? ` / 第${part + 1}段` : ""}`.slice(
              0,
              240
            ),
          description: (index
            ? `「${item.name}」的参考资料：${resource.name}${referenceTitle ? `；${referenceTitle}` : ""}`
            : item.summary || bundle.description || item.description || ""
          ).slice(0, 2000),
          content: content + note,
          source: "attached-skill",
          kind: "other"
        })
      );
    }
  }
  const references = skills.filter(
    (skill) => skill.id !== `cloud:${item.skillId}`
  );
  if (references.length)
    skills[0]!.content += `${CLOUD_SKILL_REFERENCE_DIRECTORY}${references.map((skill) => `- ${skill.title}（ID：${skill.id}）`).join("\n")}`;
  return skills.map((skill) => CloudSkillRuntimeSkillSchema.parse(skill));
}
