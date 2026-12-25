import { createRequire } from "node:module";
import { posix, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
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
  validateStageInstructions(entries);
  validateLongGenreAbstraction(suite, item, entries);
  validateProseGuidance(item, entries);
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

export function validateLongGenreAbstraction(suite, item, entries) {
  const files = new Map(
    entries.map((entry) => [entry.name, entry.data.toString("utf8")])
  );
  const anchors = [
    "沈清梨",
    "许肆",
    "树荫下看着凉快",
    "烟酒店代币",
    "林折",
    "闭锁",
    "退租交接单",
    "八千违约",
    "青铜兵营",
    "物价十倍",
    "七日兽潮",
    "全技能加七护身符",
    "全技能 +7",
    "落后四球",
    "最后十五分钟",
    "三万八彩礼",
    "九十平婚前房",
    "每月三千",
    "水煮蛋",
    "县试只剩二十天",
    "最后一个水煮蛋",
    "红衣宿管",
    "监控空无一人",
    "声音来自天花板",
    "99%良品率",
    "搓子弹",
    "辐射税",
    "地火房铜牌",
    "柴痕",
    "百年纯阳丹",
    "异常体征与通报冲突",
    "旧伤或身份档记录复验",
    "当票确认日期",
    "封店早于出票",
    "防窥玻璃",
    "车外拍摄说辞",
    "病兽进食习性",
    "守山人承担守门",
    "国运连败",
    "按字数提交民俗限制",
    "败家事由与官面追责重叠",
    "国运连败压顶，旧方案失效",
    "主角按字数提交民俗限制，让参谋读出冲突",
    "遗产争执与女主核权责",
    "盘点损坏旧物和实际收益",
    "急救室和另一场社交在电话里对照",
    "讲解收益和保护条件的实际边界",
    "恋综当公费出游",
    "首笔松弛积分",
    "伴生能力不合条件只获补贴",
    "底舱工人见固定排风费",
    "六枚合格的虚构耗材",
    "签筒藏卡槽",
    "死亡半区",
    "三天交租",
    "盘灵田租耗和丹房缴费",
    "收录机制迟于现实压力",
    "每月三千分配账",
    "县试二十天",
    "天花板上的红衣宿管",
    "分家字据划锅、地、旧债",
    "试做的第一份仍留家用",
    "暴雨中便利店像安全点",
    "主角留最后一次额度并改变去向",
    "灾前回档让她拒绝重复旧选择",
    "女主返回背受伤者穿过浓烟",
    "边关发配限时选户",
    "立约并盘家中口粮",
    "找到长辈也得背责的位置",
    "可查回执与关系物",
    "助听物与档案反证广播字幕",
    "对手前两档资源对比",
    "一赔十二",
    "三天内交齐灵田租",
    "半盘苗隔夜对照",
    "首批够卖的货验场",
    "荒野险情使收录机制迟于现实压力亮出",
    "短兵器和到账的能力完成首次可见破防"
  ];
  if (
    suite === "webnovel-long" &&
    item.skillId === "maomao-webnovel-long-market"
  ) {
    const cards = [...files].filter(([name]) =>
      /^references\/genre-[^/]+\.md$/u.test(name)
    );
    const headings = [
      "题材契约",
      "引擎",
      "槽位表",
      "双轨载体",
      "禁止漂移",
      "只读样本"
    ];
    if (
      cards.length !== 7 ||
      cards.some(
        ([_name, body]) =>
          headings.some((heading) => !body.includes(heading)) ||
          !body.includes("samples/long-market-samples.md")
      )
    )
      throw new Error(
        "Long genre cards require six abstraction headings and the read-only sample link"
      );
    for (const [name, body] of files)
      if (
        name.startsWith("references/") &&
        !name.includes("/samples/") &&
        anchors.some((anchor) => body.includes(anchor))
      )
        throw new Error(`Migrated sample anchor leaked into ${name}`);
  }
  if (
    suite === "webnovel-exemplars" &&
    item.skillId === "maomao-webnovel-exemplars"
  )
    for (const [name, body] of files)
      if (
        /^references\/exemplar-[^/]+\.md$/u.test(name) &&
        anchors.some((anchor) => body.includes(anchor))
      )
        throw new Error(`Migrated sample anchor leaked into ${name}`);
  if (
    suite === "webnovel-long" &&
    item.skillId === "maomao-webnovel-long-team"
  ) {
    for (const name of [
      "SKILL.md",
      "agent-team.json",
      "references/room-contract.md"
    ]) {
      const body = files.get(name) ?? "";
      if (
        !/story-slots|槽位契约|story slots/iu.test(body) ||
        !/盲抽|不得盲|no blind/iu.test(body) ||
        !/样本挪用/u.test(body)
      )
        throw new Error(
          `Long team anti-homogenization rules missing in ${name}`
        );
      if (body.includes("作者跳过或要求直接给方向时，用引擎菜单兜底"))
        throw new Error(`Blind-roll fallback leaked into ${name}`);
    }
  }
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
    (reference !== undefined || manifest.teamReference !== undefined) &&
    (!reference ||
      manifest.bundles.filter((bundle) => bundle.purpose === "team").length !==
        1 ||
      manifest.teamReference?.skillId !== reference.skillId ||
      manifest.teamReference?.teamId !== reference.teamId);
  const unreferencedTeam =
    !reference && manifest.bundles.some((bundle) => bundle.purpose === "team");
  if (commonInvalid || skillOnlyInvalid || teamSuiteInvalid || unreferencedTeam)
    throw new Error("Invalid or inconsistent web-novel suite manifest");
}

/** Stage language applies to instructions, not dates, hashes or protocol IDs. */
export function validateStageInstructions(entries) {
  const retired =
    /槽位派工|每次派工|派工模板|退回局部修改|时派发|总编向成员|交总编|交写作岗|审稿.{0,8}只标明|团队成员|统一智能体(?:指派|派发)|你运行在pure-read|审稿(?:只定位|仅定位|不自行改写)|审写分离|修订由作者处理|交给总编|交写作岗|唯一独立审稿|正文主笔|审稿编辑|团队运行与交接边界|团队模式按当前缺口派工|(?<![\w:./-])0[1-4](?:\/0[1-4])*(?![\w:./-])/u;
  for (const entry of entries) {
    if (!/\.(?:md|json)$/u.test(entry.name)) continue;
    // Normalize only a complete chapter number for this check. Keep the rest
    // of the line (including any real handoff such as 交回03) under review.
    const instructions = entry.data
      .toString("utf8")
      .replace(/第0([1-4])章/gu, "第$1章");
    if (retired.test(instructions))
      throw new Error(`Retired team instruction: ${entry.name}`);
  }
}

/** Guard the prose contract where cloud bundles are assembled, including CI. */
export function validateProseGuidance(item, entries) {
  if (!/^maomao-webnovel-(?:long|short)-prose$/u.test(item.skillId)) return;
  const files = new Map(
    entries.map((entry) => [entry.name, entry.data.toString("utf8")])
  );
  const suffix = item.skillId.includes("-short-") ? "-short" : "";
  for (const name of [
    `references/anti-ai-slop${suffix}.md`,
    `references/anti-ai-review${suffix}.md`
  ]) {
    const text = files.get(name) ?? "";
    if (name.includes("anti-ai-review")) {
      if (
        !/S21/u.test(text) ||
        !/S17/u.test(text) ||
        !/电报体/u.test(text) ||
        !/建议/u.test(text)
      )
        throw new Error(`Missing layered prose guidance: ${name}`);
    } else if (
      !/完整语意/u.test(text) ||
      !/作者/u.test(text) ||
      !/心理/u.test(text) ||
      !/参考/u.test(text)
    ) {
      throw new Error(`Missing author-first prose guidance: ${name}`);
    }
    if (/分别不超 20、30、50|出现1段即P0|现行硬门禁/u.test(text))
      throw new Error(`Obsolete sentence quota: ${name}`);
  }
  const examples =
    files.get(`references/anti-ai-contrastive-examples${suffix}.md`) ?? "";
  if (
    !/仅供正文写作阶段/u.test(examples) ||
    !/严禁照搬示例中的人名、道具、设定或剧情/u.test(examples)
  )
    throw new Error("Missing prose-only sample isolation");
  const passages = [
    ...examples.matchAll(
      /<!-- human-excerpt:(\d+):start -->\n([\s\S]*?)\n<!-- human-excerpt:\1:end -->/gu
    )
  ];
  if (passages.length < 2 || passages.length > 3)
    throw new Error("Expected two or three verified prose excerpts");
  for (const [_, id, quoted] of passages) {
    const text = quoted
      .split("\n")
      .map((line) => line.replace(/^> ?/u, ""))
      .join("\n");
    const prefix = examples.slice(
      0,
      examples.indexOf(`<!-- human-excerpt:${id}:start -->`)
    );
    const expected = [
      ...prefix.matchAll(/<!-- excerpt-sha256:([a-f0-9]{64}) -->/gu)
    ].at(-1)?.[1];
    if (
      !expected ||
      createHash("sha256").update(text).digest("hex") !== expected
    )
      throw new Error(`Prose excerpt ${id} differs from its verified source`);
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const {
    CLOUD_WRITING_SUITES,
    cloudWritingSourceForSuite,
    cloudWritingBundleEntries
  } = await import("./package-cloud-writing-skills.mjs");
  let count = 0;
  for (const suite of CLOUD_WRITING_SUITES) {
    const root = cloudWritingSourceForSuite(suite);
    const manifest = JSON.parse(
      await readFile(join(root, "manifest.json"), "utf8")
    );
    const reference =
      suite === "webnovel-exemplars" || suite === "shortdrama"
        ? undefined
        : JSON.parse(
            await readFile(join(root, "defaults-team-reference.json"), "utf8")
          );
    if (suite !== "shortdrama")
      validateCloudWritingManifest(suite, manifest, reference);
    for (const item of manifest.bundles) {
      const entries = await cloudWritingBundleEntries(join(root, item.skillId));
      if (suite === "shortdrama") {
        validateStageInstructions(entries);
        validateCloudWritingMarkdownLinks(entries);
      } else await validateCloudWritingBundle(suite, item, entries, reference);
      count += 1;
    }
  }
  console.log(
    `Cloud writing validation passed: ${CLOUD_WRITING_SUITES.length} suites, ${count} bundles (including compatibility sources).`
  );
}
