import { NARRATION_SUMMARY, SENTENCE_PATTERNS } from "./prose-ai-patterns";
import { LONG_CARD_RULES } from "@maomaoxiezuo/contracts";
export const CHAPTER_CARD_FIELDS = [
  ["当前场景", "current scene"],
  ["主角当下目标", "protagonist goal"],
  ["主角主动动作", "protagonist action"],
  ["具体阻滞", "concrete obstacle"],
  ["本章可见变化", "visible change"],
  ["结尾动作或台词", "ending action or dialogue"],
  ["读者体验", "reader experience"]
] as const;
export const CHAPTER_CARD_GUIDANCE = LONG_CARD_RULES["zh-CN"];
export const PLANNING_PLAIN_LANGUAGE_GUIDANCE =
  "所有落盘的大纲、卷纲、剧情点、章卡与交接单用大白话交代人物、目标、选择、因果与变化，不以策划术语或 AI 总结腔代替具体故事。对白默认只写目的、立场与结果，不预写逐句台词；作者指定原句、证据和契约措辞除外。不要把章卡当正文，叙述和语言交给写作阶段。";
const PLANNING_JARGON =
  /爽点|钩子|拉扯|情绪价值|期待感|压迫感|降维打击|人物弧光|铺垫|升华|奠定基调/iu;

type Validation = { ok: true } | { ok: false; reason: string };

/** Shared by chapter cards, planning proposals and continuity handoffs. */
export function validatePlanningText(content: string): Validation {
  const jargon = content.match(PLANNING_JARGON)?.[0];
  if (jargon)
    return {
      ok: false,
      reason: `未写入：包含策划黑话「${jargon}」，请改成具体人物、地点、实物、动作、台词和结果。`
    };
  for (const [name, pattern] of [
    ...SENTENCE_PATTERNS,
    ["旁白总结", NARRATION_SUMMARY] as const
  ]) {
    // Exported patterns are global: never mutate shared lastIndex across validations.
    if (new RegExp(pattern.source, pattern.flags).test(content))
      return {
        ok: false,
        reason: `未写入：包含 AI 总结腔「${name}」，请直接写发生了什么。`
      };
  }
  return { ok: true };
}

const ABSTRACT =
  /霸气震慑|眼神冰冷|内心震撼|升华主题|情绪拉满|气场全开|震撼全场|注脚|缩影|灵魂碰撞|命运的齿轮|心灵震撼|dominat(?:e|ing) aura|thematic sublimation/iu;
const CARRIER =
  /[“”「」]|\d|账|钱|门|纸|钥匙|桌|杯|册|合同|信|车|刀|票|拿|递|推|写|说|问|拒绝|签|退|锁|砸|取|交|查|走|停|开|关|读|撕|藏|拍|付|夺|找|买|卖|搬|到|柜|屋|店|场|室|hall|room|door|say|ask|give|take|pay|sign|read|write/iu;
export function chapterCardFields(content: string) {
  const fields = new Map<string, string[]>();
  let active: string | undefined;
  for (const raw of content.replace(/\r\n?/gu, "\n").split("\n")) {
    const line = raw
      .replace(/^[ \t#>*-]+/u, "")
      .replace(/\*\*|__/gu, "")
      .replace(/^(?:\d+|[一二三四五六七八九十]+)[.、)）]\s*/u, "")
      .trim();
    const field = CHAPTER_CARD_FIELDS.find((names) =>
      names.some((name) => new RegExp(`^${name}(?:[：:]|$)`, "iu").test(line))
    );
    if (field) {
      active = field[0];
      fields.set(active, [line.replace(/^[^：:]+[：:]?/u, "").trim()]);
    } else if (
      /^\s*#{1,6}\s/u.test(raw) ||
      /^(?:写作叮嘱|写作上下文|对白意图|Writing reminders|Writing context|Dialogue intent)(?:[：:]|$)/iu.test(
        line
      )
    ) {
      active = undefined;
    } else if (active) fields.get(active)!.push(raw);
  }
  return fields;
}

export function validateChapterCard(
  content: string,
  previousContent = ""
): Validation {
  if (!content.trim()) return { ok: true }; // Empty structure creation remains valid.
  const plainLanguage = validatePlanningText(content);
  if (!plainLanguage.ok) return plainLanguage;
  const fields = chapterCardFields(content);
  for (const [name] of CHAPTER_CARD_FIELDS) {
    // A populated pre-upgrade card can still receive unrelated edits.
    if (
      name === "读者体验" &&
      !fields.has(name) &&
      previousContent.trim() &&
      !chapterCardFields(previousContent).has(name)
    )
      continue;
    const body = fields.get(name)?.join("\n").trim() ?? "";
    if (
      body.replace(/[\s：:。]/gu, "").length < 2 ||
      /^(?:无|待定|TBD|暂无|略)[。\s]*$/iu.test(body)
    )
      return {
        ok: false,
        reason: `章卡缺少具体字段：${name}。${CHAPTER_CARD_GUIDANCE}`
      };
    if (
      ABSTRACT.test(body) &&
      !CARRIER.test(body.replace(new RegExp(ABSTRACT.source, "giu"), ""))
    )
      return {
        ok: false,
        reason: `章卡「${name}」只有抽象情绪，须写出动作、实物或台词。`
      };
  }
  return { ok: true };
}
