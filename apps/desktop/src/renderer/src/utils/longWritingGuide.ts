import type { LongWorkspaceIndexSnapshot } from "@maomaoxiezuo/contracts/renderer";
import type { WebnovelDailyWorkflowPrompt } from "./webnovelOnboardingPrompts";
import type { LongWorkspaceRendererApi } from "../types/longWorkspace";
import type { OfficialFusionCatalog } from "@maomaoxiezuo/contracts/renderer";
import {
  fallbackOfficialFusionCatalog,
  type FusionPick
} from "./longFusionGenes";
import { fusionTrialPrompt, type FusionSource } from "./longFusionTrial";

export async function guideCardStatus(
  api: LongWorkspaceRendererApi | undefined,
  index: LongWorkspaceIndexSnapshot | null,
  chapterId: string
): Promise<"ready" | "empty" | "error"> {
  const chapter = index?.chapters.find(
    (item) => item.chapterCardId === chapterId
  );
  if (!api || !index || !chapter || chapter.bodyStatus !== "empty")
    return "error";
  const { card } = chapter;
  try {
    let offset = 0;
    for (;;) {
      const page = await api.readDocument({
        bookId: index.bookId,
        fileId: card.id,
        offset,
        maxCharacters: 8192
      });
      if (
        page.bookId !== index.bookId ||
        page.file.id !== card.id ||
        page.file.updatedAt !== card.updatedAt ||
        page.offset !== offset
      )
        return "error";
      if (page.content.trim()) return "ready";
      if (page.nextOffset === null) return "empty";
      if (page.nextOffset <= offset) return "error";
      offset = page.nextOffset;
    }
  } catch {
    return "error";
  }
}

type GuideDocumentReadiness = "ready" | "empty" | "error";

async function guideDocumentReadiness(
  api: LongWorkspaceRendererApi | undefined,
  index: LongWorkspaceIndexSnapshot,
  file: { id: string; updatedAt: string }
): Promise<GuideDocumentReadiness> {
  if (!api) return "error";
  try {
    let offset = 0;
    for (;;) {
      const page = await api.readDocument({
        bookId: index.bookId,
        fileId: file.id,
        offset,
        maxCharacters: 8192
      });
      if (
        page.bookId !== index.bookId ||
        page.file.id !== file.id ||
        page.file.updatedAt !== file.updatedAt ||
        page.offset !== offset
      )
        return "error";
      if (page.content.trim()) return "ready";
      if (page.nextOffset === null) return "empty";
      if (page.nextOffset <= offset) return "error";
      offset = page.nextOffset;
    }
  } catch {
    return "error";
  }
}

export type LongPlanningGate = {
  id: "ready" | "next_ten" | "first_volume" | "volume_outline" | "whole_book";
  requiresConfirmation: boolean;
};

/** Both the lightweight catalog and the active workspace use per-volume order. */
export function orderedGuideCards(
  volumes: readonly { id: string; order: number }[],
  cards: LongWorkspaceIndexSnapshot["plot"]["chapterCards"]
) {
  const order = new Map(volumes.map((volume) => [volume.id, volume.order]));
  return [...cards].sort(
    (a, b) =>
      (order.get(a.volumeId) ?? Infinity) -
        (order.get(b.volumeId) ?? Infinity) ||
      a.narrativeOrder - b.narrativeOrder
  );
}

export async function guidePlanningGate(
  api: LongWorkspaceRendererApi | undefined,
  index: LongWorkspaceIndexSnapshot | null,
  targetChapterId?: string
): Promise<LongPlanningGate> {
  if (!index) return { id: "ready", requiresConfirmation: false };
  const context = guideContext(index);
  const volumes = [...index.plot.volumes].sort(
    (a, b) => a.order - b.order || a.id.localeCompare(b.id)
  );
  const firstVolume = volumes[0];
  const volumeOrder = new Map(volumes.map(({ id, order }) => [id, order]));
  const cards = orderedGuideCards(volumes, index.plot.chapterCards);
  const chapterById = new Map(
    index.chapters.map((chapter) => [chapter.chapterCardId, chapter])
  );
  const targetId = targetChapterId ?? context.empty[0]?.id;
  const targetCardIndex = cards.findIndex(({ id }) => id === targetId);
  const targetCard = targetCardIndex >= 0 ? cards[targetCardIndex] : undefined;
  const targetVolume = targetCard
    ? volumes.find(({ id }) => id === targetCard.volumeId)
    : undefined;
  const firstVolumeCards = firstVolume
    ? cards.filter(({ volumeId }) => volumeId === firstVolume.id)
    : [];
  const isFirstVolumeEnding = Boolean(
    targetCard &&
    firstVolume &&
    targetCard.volumeId === firstVolume.id &&
    firstVolumeCards.at(-1)?.id === targetCard.id
  );
  const isLaterVolume = Boolean(
    targetCard &&
    firstVolume &&
    (volumeOrder.get(targetCard.volumeId) ?? 0) > firstVolume.order
  );
  const wholeBookDue = isFirstVolumeEnding || isLaterVolume;
  const openingThree = cards.slice(0, 3);
  const openingThreeWritten =
    openingThree.length === 3 &&
    openingThree.every(
      ({ id }) => chapterById.get(id)?.bodyStatus === "written"
    );
  if (openingThreeWritten) {
    const nextTen = cards.slice(3, 13);
    const nextTenReady =
      nextTen.length === 10 &&
      (
        await Promise.all(
          nextTen.map((card) => {
            const chapter = chapterById.get(card.id);
            return chapter
              ? guideDocumentReadiness(api, index, chapter.card)
              : Promise.resolve("error" as const);
          })
        )
      ).every((status) => status === "ready");
    if (!nextTenReady) return { id: "next_ten", requiresConfirmation: false };
    const nextTenWritten = nextTen.every(
      ({ id }) => chapterById.get(id)?.bodyStatus === "written"
    );
    const firstVolumeOutlineMissing = !firstVolume?.summary.trim();
    const firstVolumeCheckpoint = targetCardIndex === 13;
    if (
      nextTenWritten &&
      !wholeBookDue &&
      (firstVolumeOutlineMissing || firstVolumeCheckpoint)
    )
      return {
        id: "first_volume",
        requiresConfirmation: !firstVolumeOutlineMissing
      };
  }

  if (targetCard && firstVolume) {
    if (wholeBookDue) {
      const bookLineReady =
        (await guideDocumentReadiness(api, index, index.bookLine)) === "ready";
      return { id: "whole_book", requiresConfirmation: bookLineReady };
    }
  }

  if (targetCard && targetVolume) {
    const volumeCards = cards.filter(
      ({ volumeId }) => volumeId === targetVolume.id
    );
    const isVolumeOpening = volumeCards[0]?.id === targetCard.id;
    if (isVolumeOpening && !targetVolume.summary.trim())
      return { id: "volume_outline", requiresConfirmation: false };
  }

  return { id: "ready", requiresConfirmation: false };
}

export function writingGuide(en: boolean) {
  const rows: [string, string, string, string, string, string][] = en
    ? [
        [
          "idea",
          "New idea",
          "Start with an idea—or find one together",
          "Your premise, readers and boundaries",
          "A brief separating decisions, possibilities and gaps. Ask only the next essential question.",
          "Premise and readership"
        ],
        [
          "fusion",
          "Idea fusion",
          "Can one incident make both ideas work?",
          "Idea cards, notes, reference novels or choices in the planning chat",
          "Try a hook and the choice it forces. Confirm the long arc to review a storyline proposal. Only accepting the proposal changes the plan.",
          "Which elements to keep, combine or replace"
        ],
        [
          "scan",
          "Existing book",
          "Reconstruct the story so far",
          "Saved chapters, cast, outline and ledger",
          "Read in batches. Cite chapters, distinguish facts from inferences and conflicts, and identify unread sections. Read only. Confirm each finding separately.",
          "Facts to keep and where to resume"
        ],
        [
          "engine",
          "Story engine",
          "Why keep reading?",
          "Brief and audience",
          "Compare the protagonist’s long-term pursuit, opposition and stakes. Consider the intended reader experience and consequences of choices.",
          "Central conflict and reader promise"
        ],
        [
          "cast",
          "World & cast",
          "What makes each person act?",
          "Premise and established facts",
          "World rules and exceptions, character goals, knowledge, alliances and turning points. Only plan what the story needs.",
          "Rules, relationships and secrets"
        ],
        [
          "book_plan",
          "Book arc",
          "Complete the current volume or whole-book outline",
          "Main story and character arcs",
          "Complete each volume outline before drafting its first chapter. Complete the whole-book outline, including every planned volume and the ending direction, before drafting the first volume's final chapter. Track changes in reader hopes and their payoff.",
          "Saved and confirmed volume and whole-book outlines"
        ],
        [
          "rolling_plan",
          "Near outline",
          "Plan the next ten chapters",
          "Current volume, last ending and open threads",
          "After the opening three chapters are saved, plan and save the next ten chapter plots before drafting chapter 4. After those ten chapters are written, complete the first-volume outline before continuing. Trace what sustains or changes reader hopes chapter by chapter.",
          "Ten saved chapter plans"
        ],
        [
          "voice",
          "Voice test",
          "Find the voice",
          "Approved sample or starting excerpt and brief",
          "Read the author's selected sample first. Show exactly two clearly labeled short prose versions of the same book-specific moment: A stays close to the viewpoint character's plain, direct thoughts; B uses slightly more narrative distance. In both, favor plain language, natural short sentences, one sentence per line when it reads well, and deliberate pause lines such as “But.” Do not fragment ordinary sentences mechanically; keep actions, thoughts and choices easy to follow. Borrow expression only, never sample facts or plot. Do not blend the versions, claim the author chose one, or set an anchor. End by asking which version is closer. Chat only; do not save.",
          "Read both and choose the voice"
        ],
        [
          "chapter_card",
          "Chapter card",
          "Plan a chapter",
          "Outline, cast and current state",
          "Propose the scene, goal, choice, obstacle, result and ending. Check viewpoint and secrets. Add Reader experience to new cards, grounding entry and exit feelings in events.",
          "Approve the card before drafting"
        ],
        [
          "slow_draft",
          "Full chapter",
          "Draft one complete chapter",
          "Saved card, current state, previous ending and chosen voice",
          "Check the target, confirmed card and voice first. Stop to ask if uncertain. Use relevant facts and time reveals for the intended reader experience. Submit one full chapter for review, no ledger changes.",
          "Accept, edit, rewrite or pause"
        ],
        [
          "ecg_review",
          "Review",
          "Read for continuity",
          "Saved chapter, plan and previous ending",
          "Quote evidence for timeline, knowledge, motivation, repetition, early reveals and rushed payoffs. Review only; do not edit. Leave reading judgment to the author.",
          "Keep or revise specific passages"
        ],
        [
          "state",
          "Continuity",
          "Record what changed",
          "Accepted prose and preceding ledger",
          "Check the accepted chapter first. Cite evidence for changes to facts, time, relationships, clues and next handoff. Exclude planned events and inferences. Propose only the delta.",
          "Check the changes before committing"
        ],
        [
          "volume",
          "Volume recap",
          "Close the volume",
          "Accepted chapters, ledger and volume plan",
          "Compare promises to payoffs. Identify unresolved threads, fatigue risks and visible turns. Offer next-volume directions without rewriting earlier chapters.",
          "What to carry into the next volume"
        ]
      ]
    : [
        [
          "idea",
          "新书灵感",
          "没灵感也能开始",
          "从喜欢的题材、人物或情绪找到故事入口",
          "整理题材、卖点、篇幅和禁区，分清已定、暂定和待提案。只追问影响下一步的缺口。",
          "故事前提与目标读者"
        ],
        [
          "fusion",
          "融梗试推",
          "能不能让一件事同时击中几个看点？",
          "创意基因、手填看点、参考书或规划对话里的选项",
          "先看钩子、转折和人物选择。确认长线后可审阅《全书故事线》提案，手动批准才写入。",
          "哪些要保留、合并或替换"
        ],
        [
          "scan",
          "旧作接入",
          "梳理已有故事",
          "已有正文、人物档案、大纲与账本",
          "分批盘点，标明已读和未读范围。按原文事实、模型推断、资料冲突分类，逐条给出章节证据并请我逐项确认。只读，不改原稿。",
          "沿用哪些事实，从哪里续写"
        ],
        [
          "engine",
          "故事立项",
          "读者为什么愿意追下去？",
          "创作简报与读者期待",
          "比较主角长期追求、阻力和失败后果。结合作者想给读者的感受，推演人物选择的后果。",
          "核心冲突与追读理由"
        ],
        [
          "cast",
          "世界与人物",
          "谁会因为什么做出选择？",
          "已定前提与原文事实",
          "只补故事需要的规则与例外，梳理人物欲望、知情边界、利益关系和关系转折。",
          "关键规则、关系与秘密"
        ],
        [
          "book_plan",
          "全书骨架",
          "完成当前卷纲或全书大纲",
          "故事主线、人物变化与现有卷纲",
          "每卷第一章开写前完成该卷大纲。第一卷最后一章开写前，完成覆盖所有计划卷和结局方向的全书大纲。写清各卷如何延续、改变和回应读者的期待。",
          "已保存并确认卷纲与全书大纲"
        ],
        [
          "rolling_plan",
          "近期大纲",
          "规划接下来的十章",
          "当前卷、上章结尾与未兑现伏笔",
          "黄金三章正文保存后，先规划并保存紧随其后的十章剧情，再继续写第4章。十章写完后先补完第一卷剧情大纲。检查重复情节、时间线与动机。逐章说明读者在等什么、哪件事改变或延续这种感受。",
          "已保存的十章剧情"
        ],
        [
          "voice",
          "文风试写",
          "找到这本书的声音",
          "创作简报、作者样章或初始参考片段",
          "先读取作者选定的真实样章。严格给出 A、B 两段同一书内情境的短试写：A 贴近人物，用人物自己的大白话写心里判断；B 稍微拉开叙述距离。两段都用大白话和自然短句，旁白、动作、心理和转场也要顺口，叙述拉远了也别改用书面腔。可以一行一句。不要机械拆碎正常句子，动作—想法—选择的因果要一遍能懂。只借表达方式，不挪用样章事实或桥段。不得把两段混写，不得声称作者已经选定，不得自动设锚点。最后明确询问作者哪段更接近。仅在对话试读，不保存。",
          "连读后选择文风与样稿"
        ],
        [
          "chapter_card",
          "本章章卡",
          "规划下一章的变化",
          "近期大纲、出场人物与当前状态",
          "拟定场景、目标、选择、阻力、结果和结尾，核对视角与不能提前揭示的信息。新卡另列读者体验，用事件写清进入本章和读完时的感受。",
          "章卡确认后再动笔"
        ],
        [
          "slow_draft",
          "整章写作",
          "按章卡写一章连载网文",
          "已存章卡、人物状态、前章结尾与选定文风",
          "承接人物口吻和前章因果，写出主角的判断与选择。按读者体验安排揭晓与余韵。只交一章小说正文候选，不拆集，不更新账本。",
          "接受、局部修改、重写或暂缓"
        ],
        [
          "ecg_review",
          "审读修改",
          "检查本章与连续性",
          "已保存正文、章卡与上章结尾",
          "引用原句，检查时间、人物知情范围、动机和重复表达，对照读者体验检查是否泄底或匆匆收场。只审不改，连读感受留给作者。",
          "保留原稿或指定返修位置"
        ],
        [
          "state",
          "状态更新",
          "这章究竟改变了什么？",
          "已接受的正文与前序账本",
          "先核对正文已经接受。逐条列出人物、关系、时间、伏笔和下章交接的变化及原文证据。排除大纲未发生事件与推测，只提议变更项。",
          "核实差异后再提交账本"
        ],
        [
          "volume",
          "卷末复盘",
          "回看本卷的承诺与兑现",
          "已接受章节、连续性账本与卷纲",
          "核对未收伏笔、读者期待、重复风险与可见转折。给出下一卷的方向，不回写旧章。",
          "哪些线索带进下一卷"
        ]
      ];
  return rows.map(([id, title, goal, input, output, decision]) => ({
    id,
    title,
    goal,
    input,
    output,
    decision,
    role:
      id === "voice" || id === "slow_draft" || id === "state"
        ? ("drafting" as const)
        : id === "ecg_review"
          ? ("review" as const)
          : ("planning" as const)
  }));
}

export function guideContext(index: LongWorkspaceIndexSnapshot | null) {
  const chapters = index?.chapters ?? [];
  const saved = chapters.filter((c) => c.bodyStatus === "written");
  const ledger = saved.filter((c) => c.commitId).length;
  const byId = new Map(chapters.map((c) => [c.chapterCardId, c]));
  const cards = orderedGuideCards(
    index?.plot?.volumes ?? [],
    index?.plot?.chapterCards ?? []
  );
  const empty = cards.filter((c) => byId.get(c.id)?.bodyStatus === "empty");
  const writtenCards = cards.filter(
    (c) => byId.get(c.id)?.bodyStatus === "written"
  );
  const pending = writtenCards.find((c) => {
    const chapter = byId.get(c.id);
    return chapter?.bodyStatus === "written" && !chapter.commitId;
  });
  return { written: saved.length, ledger, empty, pending, writtenCards };
}

export function guideHeading(title: string, en: boolean) {
  return en ? `[Novel guide · ${title}]` : `【长篇向导 · ${title}】`;
}

/** Use the same message for the author’s estimate and the planning event. */
export function fusionGuideMessage(
  title: string,
  en: boolean,
  brief: string,
  sources: readonly FusionSource[],
  picks: readonly FusionPick[] = [],
  catalog: OfficialFusionCatalog = fallbackOfficialFusionCatalog,
  fanqie = false,
  currentGenre?: string
) {
  return `${guideHeading(title, en)}\n${fusionTrialPrompt(brief, en, sources, picks, catalog, fanqie, currentGenre)}`;
}

export async function guidePrompt(
  step: ReturnType<typeof writingGuide>[number],
  en: boolean,
  target: string,
  brief = "",
  sources: readonly FusionSource[] = [],
  picks: readonly FusionPick[] = [],
  catalog: OfficialFusionCatalog = fallbackOfficialFusionCatalog,
  fanqie = false,
  currentGenre?: string
) {
  if (step.id === "fusion")
    return fusionGuideMessage(
      step.title,
      en,
      brief,
      sources,
      picks,
      catalog,
      fanqie,
      currentGenre
    );
  const heading = guideHeading(step.title, en);
  const { webnovelDailyWorkflowPrompts } =
    await import("./webnovelOnboardingPrompts");
  const daily: WebnovelDailyWorkflowPrompt | undefined =
    webnovelDailyWorkflowPrompts(en ? "en-US" : "zh-CN", "long").find(
      (item) => item.id === step.id
    );
  const decision = [
    "idea",
    "engine",
    "cast",
    "book_plan",
    "rolling_plan",
    "volume"
  ].includes(step.id);
  return [
    heading,
    target,
    target &&
      (en
        ? "Use only the specified chapter ID. If it cannot be verified, stop and ask."
        : "只处理指定 ID 的章节，不以当前编辑器选区替代。无法核实时停下询问。"),
    step.id === "idea" &&
      (en
        ? "If the author has no idea or says they do not know, reassure them that is fine. Ask one easy question about a genre, character, situation, feeling or reading experience they enjoy; if they still are unsure, offer 2–3 distinct book-specific starting ideas with simple tradeoffs and let them choose, combine, edit or reject. Keep them provisional."
        : "如果作者没灵感或说不知道，先告诉作者没关系。用一个容易回答的问题，从喜欢的题材、人物、处境、情绪或阅读体验找入口；仍拿不准时，给2–3个贴合本书、彼此不同的起点并说明简单取舍，允许选择、组合、修改或拒绝，保持为暂定项。"),
    en
      ? `Read: ${step.input}. ${step.output} Confirm: ${step.decision}.`
      : `依据：${step.input}。${step.output}请我确认：${step.decision}。`,
    daily?.prompt,
    decision &&
      (en
        ? "For unresolved choices, compare 2–3 distinct options and tradeoffs with ask_user_question. For adaptation-oriented novels, evaluate visible choices and relational tension without scripting episodes."
        : "未定方向用 ask_user_question 比较 2–3 个实质不同方案与取舍，允许组合或重提。短剧改编向同时评估可视化选择与关系张力，以网文追读为主，不拆集、不写剧本。"),
    en
      ? "Use current saved sources, not chat alternatives. Stop at this step."
      : "以最新已保存资料为准，聊天备选不是事实。只做本步。",
    step.id === "slow_draft"
      ? en
        ? "I confirmed the card and voice. Read the specified saved card and submit one complete novel chapter for manual approval, without logging continuity. Stop only for missing or conflicting evidence."
        : `我已确认本章章卡和文风。先读指定章卡，按本书已定题材和篇幅写成一章连载网文，直接提交该章正文提案供我手动审批。除非资料缺失或冲突，不再重复询问。不得提交账本。
从这个人物今天摊上的具体事写起，别用通用夜景、天气或气氛套话垫场。写出他凭什么察觉不对、心里怎么算、试了什么、结果怎样，给一件事展开来回的篇幅，不把章卡逐句扩写成交代梗概。没定篇幅时参照本书相邻正常章节或题材预设；开篇均无可参照时以约两千字为参考，不靠重复反应凑长。
交稿前沿人物走一遍：换地点了吗，东西在哪儿，隔着门能否看到、听到或拿到，谁有理由知道这件事？修好断点。章卡明确指定的最后一句或动作就是终点，不续接解释或第二次惊吓。`
      : step.id === "state"
        ? en
          ? "I accepted the saved chapter. Read it in full, check who was present, names, ownership and who knows what. Distinguish evidence from claims. Submit only a continuity proposal for manual approval. Keep the summary consistent with the files."
          : "我已接受该章保存稿。用 read 读完目标章正文，核对在场者、姓名指代、物件归属和各人知情范围。物件上的姓名不能证明归属，人物说法、猜测不是已证实的事实。逐项对照原文，未证实的保留为疑点。只提交该章状态与接续包的入账提案供我手动审批，不改正文，摘要与文件一致。"
        : ["idea", "scan", "voice", "ecg_review", "volume"].includes(step.id)
          ? en
            ? "Discuss only. Do not submit changes."
            : "本次只在对话中交流，不提交任何修改。"
          : en
            ? "Before changes show scope and impact, wait for author confirmation and use proposals. Report only verified saves."
            : "修改前列出范围与影响，等我确认后经提案处理，按回执区分已保存、待审批和失败。"
  ]
    .filter(Boolean)
    .join("\n");
}
