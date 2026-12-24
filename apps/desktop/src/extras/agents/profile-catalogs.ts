import {
  BookTitleDesignProfileSchema,
  BookSynopsisDesignProfileSchema,
  BookCoverDesignProfileSchema
} from "@maomaoxiezuo/contracts";
import titlePrompt from "./prompts/book-identity/title.txt?raw";
import fanqieShortTitlePrompt from "./prompts/book-identity/fanqie-short-title.txt?raw";
import synopsisPrompt from "./prompts/book-identity/synopsis.txt?raw";
import coverPrompt from "./prompts/book-identity/cover.txt?raw";
import {
  DEFAULT_REVISION_METHOD,
  DEFAULT_DECOMPOSITION_PROFILE,
  DEFAULT_TRANSFORMATION_PROFILE,
  DEFAULT_STYLE_COMPARISON_METHOD,
  type ExtrasAgentId,
  type ExtrasAgentProfile
} from "@maomaoxiezuo/contracts";
import { chatNormal, chatProject, chatRoleplay } from "./chat/profile-catalogs";
import longCharacterPrompt from "./prompts/long-book-analysis/character.txt?raw";
import longPlotStructurePrompt from "./prompts/long-book-analysis/plot-structure.txt?raw";
import longCommercialPrompt from "./prompts/long-book-analysis/commercial-webnovel.txt?raw";
import longStylePrompt from "./prompts/long-book-analysis/style.txt?raw";
import shortPlotStructurePrompt from "./prompts/short-book-analysis/plot-structure.txt?raw";
import shortCharacterPrompt from "./prompts/short-book-analysis/character.txt?raw";
import shortStylePrompt from "./prompts/short-book-analysis/style.txt?raw";
import longMaterialGuidePrompt from "./prompts/long-material-guide/default.txt?raw";

export type StoredExtrasAgentProfile<A extends ExtrasAgentId> = Omit<
  ExtrasAgentProfile<A>,
  "builtin"
>;

/** Built-in profiles and pre-unification settings for one extras agent. */
export interface ExtrasAgentProfileCatalog<A extends ExtrasAgentId> {
  agentId: A;
  defaults: readonly StoredExtrasAgentProfile<A>[];
  missingProfileMessage: string;
  /** One-time replacements for built-in prompts saved by earlier releases. */
  promptUpdates?: readonly { profileId: string; revision: number }[];
  /**
   * The settings file this agent used before the unified store, relative to
   * userData. It is read once, when the unified file does not exist yet, and
   * left untouched on disk.
   */
  legacy?: {
    path: readonly string[];
    profiles(raw: unknown): unknown;
  };
}

function legacyPresets(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return undefined;
  const candidate = raw as { version?: unknown; presets?: unknown };
  return candidate.version === 1 ? candidate.presets : undefined;
}

const revisionAnalysis: ExtrasAgentProfileCatalog<"revision-analysis"> = {
  agentId: "revision-analysis",
  defaults: [
    {
      id: "default",
      name: "修改分析",
      description: "从修改前后的正文差异中提炼可复用的修改技能。",
      systemPrompt: DEFAULT_REVISION_METHOD
    }
  ],
  missingProfileMessage: "修改分析方法已不存在，请刷新后重试。",
  legacy: {
    path: ["revision-analysis-settings.json"],
    profiles: (raw) =>
      raw && typeof raw === "object" && "systemPrompt" in raw
        ? [
            {
              ...revisionAnalysis.defaults[0],
              systemPrompt: (raw as { systemPrompt: unknown }).systemPrompt
            }
          ]
        : undefined
  }
};

const shortBookAnalysis: ExtrasAgentProfileCatalog<"short-book-analysis"> = {
  agentId: "short-book-analysis",
  defaults: [
    {
      selectionMode: "single",
      id: "plot-structure",
      name: "剧情结构",
      description: "逆向拆解短篇核心梗、情绪曲线与可复用剧情蓝图。",
      systemPrompt: shortPlotStructurePrompt,
      output: { domain: "material", kind: "plot", stageId: "pacing" }
    },
    {
      selectionMode: "single",
      id: "character",
      name: "人物",
      description: "逆向拆解短篇人物的欲望、恐惧、关系压制与情绪反噬。",
      systemPrompt: shortCharacterPrompt,
      output: { domain: "material", kind: "character", stageId: "character" }
    },
    {
      selectionMode: "single",
      id: "style",
      name: "文风",
      description: "逆向提取短篇语言指纹、情绪节奏与可复用文风技能。",
      systemPrompt: shortStylePrompt,
      output: {
        domain: "skill",
        kind: "style",
        stageId: "expert_section_writer"
      }
    }
  ],
  promptUpdates: [{ profileId: "plot-structure", revision: 1 }],
  missingProfileMessage: "选择的短篇拆书预设已不存在，请刷新后重试。",
  legacy: {
    path: ["config", "short-book-analysis-presets.json"],
    profiles: legacyPresets
  }
};

const longBookAnalysis: ExtrasAgentProfileCatalog<"long-book-analysis"> = {
  agentId: "long-book-analysis",
  defaults: [
    {
      id: "plot-structure",
      name: "剧情结构",
      description: "拆解大剧情发展、章节级小剧情节拍与可复用结构模板。",
      systemPrompt: longPlotStructurePrompt,
      output: { domain: "material", kind: "plot", stageId: "pacing" }
    },
    {
      id: "character",
      name: "人物",
      description: "拆解人物目标、关系、功能、选择和阶段性弧光。",
      systemPrompt: longCharacterPrompt,
      output: { domain: "material", kind: "character", stageId: "character" }
    },
    {
      id: "style",
      name: "文风",
      description: "提炼可直接交给分节写手执行的行文规则与检查清单。",
      systemPrompt: longStylePrompt,
      output: {
        domain: "skill",
        kind: "style",
        stageId: "expert_section_writer"
      }
    },
    {
      id: "commercial-webnovel",
      name: "商业网文拆书",
      description:
        "按商业网文视角拆解黄金三章、核心梗与金手指、爽点循环、断章钩子、人物功能位与可迁移文风指纹。",
      systemPrompt: longCommercialPrompt,
      output: { domain: "material", kind: "plot", stageId: "pacing" }
    }
  ],
  missingProfileMessage: "选择的长篇拆书预设已不存在，请刷新后重试。",
  legacy: {
    path: ["config", "long-book-analysis-presets.json"],
    profiles: legacyPresets
  }
};

// The previous comparison method lived in Renderer localStorage; the page
// imports it through `extrasAgentConfig.save` the first time it opens.
const styleComparison: ExtrasAgentProfileCatalog<"style-comparison"> = {
  agentId: "style-comparison",
  defaults: [
    {
      id: "default",
      name: "文风比对",
      description: "比较两份文本的文风，并给出有依据的相似度评分。",
      systemPrompt: DEFAULT_STYLE_COMPARISON_METHOD
    }
  ],
  missingProfileMessage: "文风比对方法已不存在，请刷新后重试。"
};

export const EXTRAS_AGENT_PROFILE_CATALOGS: {
  [A in ExtrasAgentId]: ExtrasAgentProfileCatalog<A>;
} = {
  "book-title-design": {
    agentId: "book-title-design",
    defaults: [
      BookTitleDesignProfileSchema.parse({
        id: "default",
        name: "通用",
        description: "读取作品，设计多种角度的书名。",
        systemPrompt: titlePrompt
      }),
      BookTitleDesignProfileSchema.parse({
        id: "fanqie-short",
        name: "番茄短篇书名",
        description: "用四大骨架与拼图法，设计突出爽点、虐点和反差的短篇书名。",
        systemPrompt: fanqieShortTitlePrompt,
        candidateCount: 8,
        titleLength: { min: 2, max: 25 },
        subtitle: "never"
      })
    ],
    missingProfileMessage: "书名设计档案已不存在，请刷新后重试。"
  },
  "book-synopsis-design": {
    agentId: "book-synopsis-design",
    defaults: [
      BookSynopsisDesignProfileSchema.parse({
        id: "default",
        name: "通用",
        description: "读取作品，设计有钩子与悬念的简介。",
        systemPrompt: synopsisPrompt
      })
    ],
    missingProfileMessage: "简介设计档案已不存在，请刷新后重试。"
  },
  "book-cover-design": {
    agentId: "book-cover-design",
    defaults: [
      BookCoverDesignProfileSchema.parse({
        id: "default",
        name: "通用",
        description: "读取作品，设计封面方案与图片提示词。",
        systemPrompt: coverPrompt
      })
    ],
    missingProfileMessage: "封面设计档案已不存在，请刷新后重试。"
  },
  "revision-analysis": revisionAnalysis,
  "short-book-analysis": shortBookAnalysis,
  "long-book-analysis": longBookAnalysis,
  "long-book-decomposition": {
    agentId: "long-book-decomposition",
    defaults: [DEFAULT_DECOMPOSITION_PROFILE],
    missingProfileMessage: "拆解方案已不存在，请刷新后重试。"
  },
  "long-book-transformation": {
    agentId: "long-book-transformation",
    defaults: [DEFAULT_TRANSFORMATION_PROFILE],
    missingProfileMessage: "改编方案已不存在，请刷新后重试。"
  },
  "continuity-state": {
    agentId: "continuity-state",
    defaults: [
      {
        id: "default",
        name: "记账小助手",
        description: "从已保存章节或剧集提取待核验的连续性状态草稿。",
        systemPrompt: "你只提取正文明确支持的连续性事实。不得补写正文没有的剧情，不得把推测当事实。输出严格 JSON；引用必须逐字来自正文。长篇输出 chapterEndState、handoff 和每个伏笔触点；剧本输出 characterState。无触点时输出空数组。"
      }
    ],
    missingProfileMessage: "记账小助手配置不存在。"
  },
  "long-material-guide": {
    agentId: "long-material-guide",
    defaults: [
      {
        id: "default",
        name: "通用仿写",
        description: "从长篇的素材中归纳仿写指南、人设功能位、爽点与开篇写法。",
        systemPrompt: longMaterialGuidePrompt.trim()
      }
    ],
    missingProfileMessage: "仿写增强档案已不存在，请刷新后重试。"
  },
  "plot-fusion": {
    agentId: "plot-fusion",
    defaults: [
      {
        id: "default",
        name: "对话融梗",
        description: "按剧情树借鉴故事张力与文风。",
        systemPrompt: `你是专业网文责编，执行“四步真融梗工法”，交付自然语言，不要求 JSON：
1. 拆骨留魂：只提取各剧情块的冲突驱动欲、信息差结构、情绪由压抑至爆发的坡度与利益博弈机制；彻底剥离原书人名、专名、原台词和外壳，不能换名照搬。
2. 因果穿针（严禁分段拼贴）：用同一套主角核心目标、人物关系网及时间／筹码／代价账本贯通剧情树；前一块付出的代价或新筹码必须直接引爆后一块。同一 fusion_group 或嵌套 sub_arc 必须揉进同一场核心冲突，交错互咬；绝不按书名写成 A→B→C→D 四段独立复述。
3. 暗线与信息差：parallel_thread 交代各方掌握的信息差及汇合引爆点；alt_branch 只写启用分支；reference 只借写法与关系张力，不当成已发生剧情。
4. 文风同频、去 AI 味：有获准原文时对齐「★ 文风基准」的句式长短、叙述距离、对白密度和情绪落点；禁止 AI 式排比总结与说教腔。严格遵守原文授权范围，材料不足就说明边界。`
      }
    ],
    missingProfileMessage: "融梗档案不存在。"
  },
  "plot-fusion-slice": {
    agentId: "plot-fusion-slice",
    defaults: [
      {
        id: "default",
        name: "故事弧切片",
        description: "按完整事件划分章节。",
        systemPrompt: "按铺垫、转折与兑现识别完整故事弧。"
      }
    ],
    missingProfileMessage: "切片档案不存在。"
  },
  "style-comparison": styleComparison,
  "chat-normal": chatNormal,
  "chat-project": chatProject,
  "chat-roleplay": chatRoleplay
};
