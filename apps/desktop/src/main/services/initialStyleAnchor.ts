import { createHash } from "node:crypto";
import {
  InitialStyleAnchorCardSchema,
  InitialStyleAnchorSchema,
  type CloudSkillRuntimeSkill,
  type WorkspaceRuntimeContext,
  type InitialStyleAnchor,
  initialStyleReference,
  styleAnchorSourceFromAgentsMd,
  upsertStyleAnchorInAgentsMd
} from "@maomaoxiezuo/contracts";

export const privateAnchorFile =
  /references\/(?:ranking-\d+-)?initial-prose-anchors\.md$/u;
/** Main-only: the IPC result is a digest, not this object. */
export function selectInitialStyleAnchor(
  skills: readonly Pick<
    CloudSkillRuntimeSkill,
    "skillId" | "title" | "content"
  >[],
  input: { skillIds: readonly string[] } & (
    { query: string } | { sha256: string }
  )
) {
  const selected = new Set(input.skillIds);
  const query = "query" in input ? input.query.toLowerCase() : "";
  const candidates = skills
    .flatMap((skill) => {
      if (
        !selected.has(skill.skillId) ||
        !/^maomao-webnovel-(?:long|short)-prose$/u.test(skill.skillId) ||
        !privateAnchorFile.test(skill.title)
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
            score:
              "sha256" in input
                ? Number(card.sha256 === input.sha256)
                : (card.id.startsWith("rank-") &&
                  query.split(/[\s,，、]+/u).includes(card.keywords[0]!)
                    ? 10000
                    : 0) +
                  card.keywords.reduce(
                    (sum, keyword) =>
                      sum +
                      (query.includes(keyword.toLowerCase())
                        ? keyword.length
                        : 0),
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

/** Only the Agent's in-memory command gets prose. Never mutate the Renderer snapshot. */
export async function withPrivateStyleAnchor(
  context: WorkspaceRuntimeContext | undefined,
  resolve: (
    kind: "long" | "short",
    sha256: string
  ) => Promise<InitialStyleAnchor> = async (kind, sha256) =>
    (
      await import("./maomaoCloudSkillService")
    ).maomaoCloudSkillService.readInitialStyleAnchor(kind, { sha256 })
) {
  const workspace = context?.longWorkspace ?? context?.shortWorkspace;
  const original = workspace?.agentsMd ?? "";
  if (
    !context ||
    !workspace ||
    styleAnchorSourceFromAgentsMd(original) !== "initial_excerpt"
  )
    return context;
  const sha256 = initialStyleReference(original);
  if (!sha256) throw new Error("内置文风锚点无效。");
  const sample = await resolve(
    context.longWorkspace ? "long" : "short",
    sha256
  );
  const merged = upsertStyleAnchorInAgentsMd(
    original,
    sample.excerpt,
    "initial_excerpt",
    [],
    {
      id: "internal",
      title: "内置文风参考",
      author: "匿名",
      chapter: "片段",
      sourceId: "internal",
      sha256,
      excerpt: sample.excerpt
    }
  );
  if (!merged.ok || merged.truncatedExcerpt || sample.sha256 !== sha256)
    throw new Error("内置文风片段加载失败。");
  return context.longWorkspace
    ? {
        ...context,
        longWorkspace: { ...context.longWorkspace, agentsMd: merged.content }
      }
    : {
        ...context,
        shortWorkspace: { ...context.shortWorkspace!, agentsMd: merged.content }
      };
}
