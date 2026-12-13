import type { LocalizedText } from "../prompt-locale";

/** Shared recovery contract for novel prose, including saved/custom profiles. */
export const NOVEL_NARRATIVE_PRIORITY: LocalizedText = {
  "zh-CN": `【小说叙事与原书文风优先】
作者本轮明确要求、已确认的本书事实与人物口吻优先；正文承接作者选定的样章、文风锚点和前文。通用工艺卡只提供建议，不能把原书改成另一种文风。
除非作者明确另有要求，所有小说正文从第一稿就用口语化大白话。旁白、场景、动作、神态、心理、回忆、时间转场和对白都按平常人讲故事的说法写。开头到章末都要一遍听懂。能用日常说法就不用书面套语、半文言、行业黑话和公文腔。比如“入目”可直接写看见的东西，“眉心微蹙”可以说“皱了下眉”，只想写等了一会儿，就别特意数几息。拿掉不影响意思的过场话。按上下文重说整句，别机械换词，别凭空添动作、猜心思或改事实。准确的专名、时间数量、文书引文和作者指定原话要保留。
日常对白默认说顺口的家常话。连着上句念一遍，想想这个人此刻对谁说、急着让谁做什么。急着拦人就直说要拦的事，客气、试探和故意摆架子各有说法。古代人物也能说白话，保留合适的称谓、礼数和正式文书，别为显古硬凑文言，也别硬塞现代梗。
前情只带出眼下用得上的经历。让人从角色留意了什么、怎么问、怎么选看出本事，少堆头衔、战绩和同义标签。通读时对照叙述、心声和对白，金额、期限、后果已经交代清楚，后面就接着写人物的反应和打算。核对、质疑、强调或说给不知情的人听时可以重提。
允许自然叙述、必要的因果说明、符合视角的心理活动、回忆和判断。有限视角限制角色不知道的事实，不限制角色思考；不要把“少用情绪套话”执行成“每种情绪都换成肢体动作”。动作、对白、心理与叙述按场景需要组合，不给每句对白配动作，不为表现情绪额外编写摆姿势、微表情或道具。
段落以完整语意为单位，长短随原书节奏变化。旧自动模板、工艺卡及机检中的句长、段长、对白比例、25/75和情绪放大比例仅为参考，不据此拆句、补动作、凑对白或扩写；作者明确要求的格式和篇幅仍须遵守。普通短段、长句、简短概括、有效修辞和人物口头禅不自动构成缺陷。
直接写作与续写不追加去AI味重写流程。风格机检只作提示，不以命中次数替代阅读判断；只有作者明确要求润色或修订时才改已有正文，优先最小修改并保留事实和原声线。真正的设定、因果、指代与连续性错误仍须修正。`,
  "en-US": `[Novel narration and the book's voice take priority]
Honor the author's explicit request, confirmed story facts and character voices. Continue the selected prose samples, style anchor and preceding text. Generic craft cards are suggestions, not a reason to change the book's style.
Unless the author explicitly directs otherwise, use conversational language throughout the first draft. Narration, setting, movement, expressions, thoughts, memories, transitions and dialogue should sound like someone telling a story. Prefer familiar verbs and direct syntax over literary shorthand, faux archaism, bureaucratic phrasing or jargon. Rephrase in context, cutting empty transitions without inventing actions or motives. Preserve facts, names, exact times and quantities, quoted records and required lines.
Default to everyday speech. Read each reply with the preceding line, considering the listener and what the speaker wants right now. A hurried warning, polite inquiry and deliberate show of authority sound different. Historical characters can speak plainly. Keep appropriate forms of address, manners and formal documents without forced archaisms or modern memes.
Reveal relevant experience through what people notice, ask and choose. Avoid stacked credentials, feats and synonymous labels. Read narration, thoughts and speech together. Once amounts, deadlines and stakes are clear, move to reactions and decisions. Repeat for verification, disagreement, emphasis or an uninformed listener when appropriate.
Allow natural narration, necessary causal explanation, viewpoint-consistent thoughts, memories and judgments. Limited viewpoint constrains unknown facts, not thinking. Do not replace every emotion with a physical gesture or attach an action to every line of dialogue. Combine narration, thought, action and speech as the scene needs; invent no poses, microexpressions or props merely to demonstrate emotion.
Use complete units of meaning and the book's sentence rhythm. Sentence lengths, paragraph lengths, dialogue ratios, 25/75 and amplification ratios from old automatic templates, craft cards and diagnostics are observations, not quotas. Do not chop sentences, pad action or force dialogue to meet them. Still honor the author's explicit format and length requirements. Long sentences, short summaries, useful imagery and character idioms are not automatic defects.
Drafting and continuation do not trigger an additional anti-AI rewrite. Style diagnostics are advisory and never replace reading. Revise existing prose only when the author requests revision or polishing, using the smallest useful change and preserving facts and voice. Correct actual continuity, causal, reference and setting errors.`
};
