import { createRequire } from "node:module";
import { posix } from "node:path";
import { packagingRequire } from "../apps/desktop/scripts/package-runtime-files.mjs";
import { extractCloudSkillBody } from "../apps/desktop/src/main/services/maomaoCloudSkillArchive.ts";

const require = createRequire(
  new URL("../apps/desktop/package.json", import.meta.url)
);
const markdown = new (require("markdown-it"))();
const yaml = packagingRequire()("yaml");
let schemas;
async function teamSchemas() {
  // Reuse the exact contracts from the pinned Vite TypeScript loader in Node's
  // CLI as well as Vitest; never create a second team validator or disk cache.
  const { createJiti } = createRequire(require.resolve("vite"))("jiti");
  schemas ??= createJiti(import.meta.url, { fsCache: false }).import(
    "../packages/contracts/src/cloud-agent-teams.ts"
  );
  return schemas;
}

/** Validate inline and reference-style links with the existing Markdown parser. */
export function validateCloudWritingMarkdownLinks(entries) {
  const names = new Set(entries.map((entry) => entry.name));
  let checked = 0;
  const visit = (tokens, filename) => {
    for (const token of tokens) {
      const href = token.attrGet("href") ?? token.attrGet("src");
      if (href && !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/iu.test(href)) {
        const target = decodeURIComponent(href.split(/[?#]/u)[0]);
        if (/\.md$/iu.test(target)) {
          const resolved = posix.normalize(
            posix.join(posix.dirname(filename), target)
          );
          if (
            target.startsWith("/") ||
            target.includes("\\") ||
            !names.has(resolved)
          )
            throw new Error(`Unresolved Markdown link: ${filename} -> ${href}`);
          checked += 1;
        }
      }
      if (token.children) visit(token.children, filename);
    }
  };
  for (const entry of entries) {
    if (entry.name.endsWith(".md"))
      visit(markdown.parse(entry.data.toString("utf8"), {}), entry.name);
  }
  return checked;
}

export async function validateCloudWritingBundle(
  suite,
  item,
  entries,
  reference
) {
  const text =
    entries.find((entry) => entry.name === "SKILL.md")?.data.toString("utf8") ??
    "";
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(text);
  if (!frontmatter)
    throw new Error(`Missing YAML frontmatter: ${item.skillId}`);
  const header = yaml.parse(frontmatter[1], {
    uniqueKeys: true,
    maxAliasCount: 0
  });
  if (
    header?.name !== item.skillId ||
    typeof header.description !== "string" ||
    !header.description.trim()
  )
    throw new Error(`Invalid skill name/description: ${item.skillId}`);
  // The actual runtime parser must observe the same fields (not e.g. a YAML
  // block scalar that it would treat as a literal pipe).
  const runtime = extractCloudSkillBody(text);
  if (
    runtime.name !== item.skillId ||
    runtime.description !== header.description.trim() ||
    !runtime.body
  )
    throw new Error(
      `Frontmatter is incompatible with cloud runtime: ${item.skillId}`
    );
  if (
    entries.some(
      (entry) =>
        entry.name === "references/ai-drama-delivery.md" ||
        entry.data
          .toString("utf8")
          .includes("【AI剧正文交付契约（由共享源生成）】")
    )
  )
    throw new Error(
      "Web-novel suites cannot contain the AI-drama delivery contract."
    );
  validateCloudWritingMarkdownLinks(entries);
  const teamEntries = entries.filter(
    (entry) => entry.name.split("/").at(-1) === "agent-team.json"
  );
  const teamEntry = teamEntries.find(
    (entry) => entry.name === "agent-team.json"
  );
  if (item.purpose === "team") {
    if (
      !reference ||
      teamEntries.length !== 1 ||
      !teamEntry ||
      item.skillId !== reference.skillId
    )
      throw new Error("Missing or mismatched team bundle");
    const { CloudAgentTeamPackageSchema } = await teamSchemas();
    const { profile } = CloudAgentTeamPackageSchema.parse(
      JSON.parse(teamEntry.data.toString("utf8"))
    );
    const workspaceType = suite === "webnovel-long" ? "long" : "short";
    if (
      profile.id !== reference.teamId ||
      profile.workspaceType !== workspaceType
    )
      throw new Error(
        "Team identity/workspace does not match defaults-team-reference.json"
      );
    const members = profile.settings.teams.flatMap((team) => team.subagents);
    if (
      members.length !== 4 ||
      new Set(members.map((member) => member.id)).size !== 4 ||
      members.some(
        (member) =>
          member.agentMode !== "pure-read" ||
          member.modelMode !== "inherit" ||
          !member.enabled
      )
    )
      throw new Error(
        "Web-novel teams require four enabled pure-read members inheriting the model."
      );
  } else if (teamEntries.length)
    throw new Error("Only the team bundle may contain agent-team.json");
}

export function validateCloudWritingManifest(suite, manifest, reference) {
  const commonInvalid =
    manifest.format !== "maomao-cloud-writing-source" ||
    manifest.version !== 1 ||
    manifest.suite !== suite ||
    !/^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/u.test(manifest.contentVersion) ||
    !Array.isArray(manifest.bundles) ||
    !manifest.bundles.length ||
    new Set(manifest.bundles.map((bundle) => bundle.skillId)).size !==
      manifest.bundles.length;
  const skillOnlyInvalid =
    suite === "webnovel-exemplars" &&
    (reference !== undefined ||
      manifest.teamReference !== undefined ||
      manifest.bundles.filter((bundle) => bundle.purpose === "team").length !==
        0 ||
      manifest.bundles.length !== 1 ||
      manifest.bundles[0]?.skillId !== "maomao-webnovel-exemplars" ||
      manifest.bundles[0]?.purpose !== "exemplars");
  const teamSuiteInvalid =
    suite !== "webnovel-exemplars" &&
    (!reference ||
      manifest.bundles.filter((bundle) => bundle.purpose === "team").length !==
        1 ||
      manifest.teamReference?.skillId !== reference.skillId ||
      manifest.teamReference?.teamId !== reference.teamId);
  if (commonInvalid || skillOnlyInvalid || teamSuiteInvalid)
    throw new Error("Invalid or inconsistent web-novel suite manifest");
}
