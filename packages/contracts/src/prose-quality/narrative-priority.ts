import type { LocalizedText } from "../prompt-locale";

/** Shared recovery contract for novel prose, including saved/custom profiles. */
export const NOVEL_NARRATIVE_PRIORITY: LocalizedText = {
  "zh-CN": `【小说叙事与原书文风优先】
作者本轮明确要求、已确认的本书事实与人物口吻优先；正文承接作者选定的样章、文风锚点和前文。通用工艺卡只提供建议，不能把原书改成另一种文风。
允许自然叙述、必要的因果说明、符合视角的心理活动、回忆和判断。有限视角限制角色不知道的事实，不限制角色思考；不要把“少用情绪套话”执行成“每种情绪都换成肢体动作”。动作、对白、心理与叙述按场景需要组合，不给每句对白配动作，不为表现情绪额外编写摆姿势、微表情或道具。
段落以完整语意为单位，长短随原书节奏变化。旧自动模板、工艺卡及机检中的句长、段长、对白比例、25/75和情绪放大比例仅为参考，不据此拆句、补动作、凑对白或扩写；作者明确要求的格式和篇幅仍须遵守。普通短段、长句、简短概括、有效修辞和人物口头禅不自动构成缺陷。
直接写作与续写不追加去AI味重写流程。风格机检只作提示，不以命中次数替代阅读判断；只有作者明确要求润色或修订时才改已有正文，优先最小修改并保留事实和原声线。真正的设定、因果、指代与连续性错误仍须修正。`,
  "en-US": `[Novel narration and the book's voice take priority]
Honor the author's explicit request, confirmed story facts and character voices. Continue the selected prose samples, style anchor and preceding text. Generic craft cards are suggestions, not a reason to change the book's style.
Allow natural narration, necessary causal explanation, viewpoint-consistent thoughts, memories and judgments. Limited viewpoint constrains unknown facts, not thinking. Do not replace every emotion with a physical gesture or attach an action to every line of dialogue. Combine narration, thought, action and speech as the scene needs; invent no poses, microexpressions or props merely to demonstrate emotion.
Use complete units of meaning and the book's sentence rhythm. Sentence lengths, paragraph lengths, dialogue ratios, 25/75 and amplification ratios from old automatic templates, craft cards and diagnostics are observations, not quotas. Do not chop sentences, pad action or force dialogue to meet them. Still honor the author's explicit format and length requirements. Long sentences, short summaries, useful imagery and character idioms are not automatic defects.
Drafting and continuation do not trigger an additional anti-AI rewrite. Style diagnostics are advisory and never replace reading. Revise existing prose only when the author requests revision or polishing, using the smallest useful change and preserving facts and voice. Correct actual continuity, causal, reference and setting errors.`
};
