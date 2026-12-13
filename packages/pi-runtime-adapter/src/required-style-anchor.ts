import { styleAnchorSourceFromAgentsMd } from "@maomaoxiezuo/contracts";
import type { AgentRunInput } from "./runtime-types";
import type { AgentRunAssembly } from "./kernel/run-plan";
import {
  isNovelWritingContext,
  stripStyleAnchorContext,
  writingContextRole
} from "./writing-context-policy";
import { loadUserStyleExemplarContext } from "./writer-style-exemplar";

/** Only the prompt copy loses the sample. Selection and validation use the original. */
export function draftingBookFacts(input: AgentRunInput): AgentRunInput {
  const context = input.workspaceContext;
  if (
    !context ||
    !isNovelWritingContext(input) ||
    writingContextRole(input) !== "drafting"
  )
    return input;
  const { longWorkspace, shortWorkspace } = context;
  const facts = <T extends { agentsMd?: string | undefined }>(book: T) => ({
    ...book,
    agentsMd: stripStyleAnchorContext(book.agentsMd ?? "")
  });
  return {
    ...input,
    workspaceContext: {
      ...context,
      ...(longWorkspace ? { longWorkspace: facts(longWorkspace) } : {}),
      ...(shortWorkspace ? { shortWorkspace: facts(shortWorkspace) } : {})
    }
  };
}

const plainVoice = {
  "zh-CN": `【样章结束。回到本书】
作者指定的真实样章是本轮最高优先级的表达参照；下面的清晰易读要求是把它落实好，不能拿“避免碎句”压掉样章中自然、简短的句子和停顿。样章不是本书事实。人物、时代、称呼、物件、规矩和事件只凭作者要求与本书资料来定；不抄原句，不把样章的开场、转折或解法换个名字再演一遍。前稿中已被作者否定的内容也不沿用。
【正文要让人一口气读懂】
作者本轮的用词要求优先于样章。除非作者另有要求，整篇用平常人讲事的大白话。旁白、动作、神态、心理、转场都和对白一样要顺口。学样章的节奏和人物口气，不跟着套书面词。用常见词和直接语序，优先写自然短句：一句先说清一个主要动作、判断或结果；按眼前发生的事、人物怎么想、接下来怎么做的顺序讲。能用简单句说清，就不绕成长定语、套层从句或抽象概括。段落保持短小，人物换人说话时另起行。完全可以一行一句。需要停顿可以另起一段，不要把正常句子机械拆碎。目标是读者扫读时不必回头找主语、猜关系或补因果。
贴着人物当下知道的事写。需要解释选择时，先让人物用自己的话把眼前的利害想明白，再行动；有现场人物时，用自然对话呈现他们各自的判断，不用旁白替他们统一讲解。对白之后不必句句附动作、眼神。保留本书人物各自的说话方式，不套用样章的专名、桥段或故事事实。工艺卡只供参考，不能为了凑节拍、反应或反转打断语气、添戏或改变因果。
交稿前默读这次新写的部分：单独听一遍没有对白的段落，把书面套话、拗口长句、含混指代和跳步因果改成一遍能懂的说法；删掉只来自样章的设定和桥段。保留本书原有悬念，不输出检查过程，不把样章出处或写作说明写进小说.`,
  "en-US": `[End of voice sample. Return to this book.]
The author's selected real sample has the highest priority for expression. These clarity instructions implement its voice; do not use “avoid choppy prose” to erase its natural short sentences and pauses. The sample is not story evidence. Use this book's facts. Never copy its names, lines, rules or plot beats.
The author’s explicit wording requests take precedence over the sample. By default keep narration, action, expression, thought and transitions as conversational as speech. Follow the sample’s rhythm without copying literary stock phrases. Prefer common words, direct word order and naturally short, complete sentences: one main action, judgment or result at a time. Explain events in the order they happen, what the viewpoint character thinks, and what they do next. Avoid long nested clauses, abstract summaries and decorative phrasing when a simple sentence is clear. Keep paragraphs short and start a new line for a new speaker. One sentence per line is welcome; keep each short sentence complete and natural rather than splitting it into fragments for effect. Make the passage easy to scan without rereading to identify speakers, references or cause and effect.
Stay within the viewpoint character's knowledge. When a choice needs explanation, let the character reason in their own plain words before acting. Use natural dialogue for people present rather than making narration explain everything. Keep each character's voice distinct; do not add a gesture to every line. Craft notes never dictate plot or interrupt causality.
Silently check passages without dialogue too. Revise stiff wording, tangled sentences, unclear references and missing causal links. Preserve intentional mysteries, remove details borrowed only from the sample, and keep checks and source notes out of the manuscript.`
};

/** Required reads are outside the optional five-second workspace preview. */
export function requiredStyleAnchorPreparation(
  input: AgentRunInput
): AgentRunAssembly["prepareInstructions"] {
  if (!isNovelWritingContext(input) || writingContextRole(input) !== "drafting")
    return undefined;
  return async ({ signal }) => {
    signal.throwIfAborted();
    const agentsMd =
      input.workspaceContext?.longWorkspace?.agentsMd ??
      input.workspaceContext?.shortWorkspace?.agentsMd ??
      "";
    const source = styleAnchorSourceFromAgentsMd(agentsMd);
    // Old machine-promoted first chapters and numerical fingerprints are not
    // author-selected real prose. Explicit materials can still supply it.
    const eligible =
      source === "book_chapter_1" || source === "fingerprint"
        ? draftingBookFacts(input)
        : input;
    const text = await loadUserStyleExemplarContext(eligible, signal);
    signal.throwIfAborted();
    if (!text.trim())
      throw new Error(
        "正文写作已停止：尚未读取真实文风片段。请加载匹配的初始样章，或点击选择已写章节作为文风锚点后重试；风格说明和节奏统计不能代替正文样本。"
      );
    const locale = input.promptLocale ?? "zh-CN";
    const heading =
      locale === "en-US"
        ? "[Required prose sample: voice only, not story facts]"
        : "【写前必读的真实文风锚点】以下只供听语气，不作本书事实。";
    const novel = !input.workspaceContext?.longWorkspace
      ? ""
      : locale === "en-US"
        ? "\nWrite a serialized novel, even on the adaptation track. Let the viewpoint character's judgments connect what happens to what they do next. Keep unresolved facts open. Deliver prose, never a screenplay, shot list or outline."
        : `\n【交付的是长篇连载网文】即便选了短剧改编向，也给读者写小说。看样章怎样用人物自己的话把眼前的麻烦、心里的判断和下一步打算串起来，再用本书人物的经历和脾气去讲。该略过的事一句带过，人物真要做选择时才写开。让读者这一章读到一点结果，又牵挂它接下来的后果。章卡留白的归属、身份和真相可以让人物猜，别替作者坐实；指定原话和收尾位置要守住。不要用集号、场次、镜头、角色名冒号、成串反应特写或策划说明代替小说叙述。`;
    return `${heading}\n${text}\n\n${plainVoice[locale]}${novel}`;
  };
}
