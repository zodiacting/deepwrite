import { NARRATION_SUMMARY, SENTENCE_PATTERNS } from "./prose-ai-patterns";
export const CHAPTER_CARD_FIELDS = [
  ["当前场景", "current scene"],
  ["主角当下目标", "protagonist goal"],
  ["主角主动动作", "protagonist action"],
  ["具体阻滞", "concrete obstacle"],
  ["本章可见变化", "visible change"],
  ["结尾动作或台词", "ending action or dialogue"]
] as const;
export const CHAPTER_CARD_GUIDANCE =
  "章卡正文须含当前场景、主角当下目标、主角主动动作、具体阻滞、本章可见变化、结尾动作或台词六项具体内容；补充实物/账目/规则、已知与未知信息、对白意图及硬省略。";
export const PLANNING_PLAIN_LANGUAGE_GUIDANCE =
  "所有落盘的大纲、卷纲、剧情点、章卡与交接单必须用大白话写清：谁在什么地方、拿什么实物或账目、做了什么动作、说了哪句意思的话、结果怎么变。严禁写入爽点、钩子、拉扯、情绪价值、期待感、压迫感、降维打击、人物弧光、铺垫、升华、奠定基调等策划黑话或评论词，也不写 AI 总结腔。章卡末尾可附 3–5 条大白话「写作叮嘱」，只说语气、避坑与重点。";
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
export function validateChapterCard(
  content: string
): { ok: true } | { ok: false; reason: string } {
  if (!content.trim()) return { ok: true }; // Empty structure creation remains valid.
  const plainLanguage = validatePlanningText(content);
  if (!plainLanguage.ok) return plainLanguage;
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
    } else if (/^\s*#{1,6}\s/u.test(raw)) {
      active = undefined;
    } else if (active) fields.get(active)!.push(raw);
  }
  for (const [name] of CHAPTER_CARD_FIELDS) {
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
