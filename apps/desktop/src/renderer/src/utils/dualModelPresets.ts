import type {
  ModelConfig,
  ThinkingLevel
} from "@maomaoxiezuo/contracts/renderer";

export type PlanningModelPresetId = "deep" | "balanced" | "custom";
export type DraftingModelPresetId = "vivid" | "steady" | "logic" | "custom";
export type DualModelPresetId = PlanningModelPresetId | DraftingModelPresetId;
export type DualModelKind = "planning" | "drafting";

export interface DualModelPresetOption {
  id: string;
  label: string;
  hint: string;
}

type PresetLocale = "zh-CN" | "en-US";

export const PLANNING_MODEL_PRESETS: Record<
  PresetLocale,
  readonly DualModelPresetOption[]
> = {
  "zh-CN": [
    {
      id: "deep",
      label: "深度推演（推荐）",
      hint: "思考拉高，适合大纲、章卡拍点、伏笔与毒点审稿"
    },
    {
      id: "balanced",
      label: "均衡规划",
      hint: "中等思考，兼顾逻辑与响应速度"
    },
    {
      id: "custom",
      label: "自定义参数",
      hint: "手动微调思考深度与温度"
    }
  ],
  "en-US": [
    {
      id: "deep",
      label: "Deep reasoning (recommended)",
      hint: "More reasoning for outlines, beat sheets, foreshadowing, and plot-hole reviews"
    },
    {
      id: "balanced",
      label: "Balanced planning",
      hint: "Medium reasoning for a balance of logic and response speed"
    },
    {
      id: "custom",
      label: "Custom parameters",
      hint: "Adjust reasoning depth and temperature manually"
    }
  ]
};

export const DRAFTING_MODEL_PRESETS: Record<
  PresetLocale,
  readonly DualModelPresetOption[]
> = {
  "zh-CN": [
    {
      id: "vivid",
      label: "网文情绪拉满（推荐）",
      hint: "关闭思考 + 高温度（约 0.85–0.9），对话锋芒与情绪起伏最强"
    },
    {
      id: "steady",
      label: "稳健连载",
      hint: "关闭思考 + 中温度（约 0.7），推进稳、少跑偏"
    },
    {
      id: "logic",
      label: "细腻强逻辑",
      hint: "低思考，适合悬疑、权谋与强推理正文"
    },
    {
      id: "custom",
      label: "自定义参数",
      hint: "手动微调思考深度与温度"
    }
  ],
  "en-US": [
    {
      id: "vivid",
      label: "Vivid web fiction (recommended)",
      hint: "Thinking off + high temperature (~0.85–0.9) for the sharpest dialogue and emotional range"
    },
    {
      id: "steady",
      label: "Steady serialization",
      hint: "Thinking off + medium temperature (~0.7) for steady progress with fewer detours"
    },
    {
      id: "logic",
      label: "Nuanced, strong logic",
      hint: "Low reasoning for mysteries, political intrigue, and tightly reasoned prose"
    },
    {
      id: "custom",
      label: "Custom parameters",
      hint: "Adjust reasoning depth and temperature manually"
    }
  ]
};

export interface DualModelPresetText {
  planning: readonly DualModelPresetOption[];
  drafting: readonly DualModelPresetOption[];
  lightweightDraftingWarning: string;
  presetLabel: string;
}

export function dualModelPresetText(locale: string): DualModelPresetText {
  if (locale.toLowerCase().startsWith("en")) {
    return {
      planning: PLANNING_MODEL_PRESETS["en-US"],
      drafting: DRAFTING_MODEL_PRESETS["en-US"],
      lightweightDraftingWarning:
        "Lightweight models can make prose feel flat or procedural. Use a flagship or strong writing model for drafting, and keep lightweight models for summaries or assistance.",
      presetLabel: "Preset"
    };
  }
  return {
    planning: PLANNING_MODEL_PRESETS["zh-CN"],
    drafting: DRAFTING_MODEL_PRESETS["zh-CN"],
    lightweightDraftingWarning:
      "检测到轻量快模型，写正文容易偏平像走流程；建议正文换用旗舰/高文笔模型，把轻量模型留给摘要或辅助。",
    presetLabel: "参数预设"
  };
}

export function pickClosestTemperature(
  options: readonly number[],
  target: number
): number | undefined {
  if (options.length === 0) return undefined;
  const preferred =
    target <= 1 ? options.filter((option) => option <= 1.05) : [...options];
  const candidates = preferred.length > 0 ? preferred : options;
  return candidates.reduce((closest, value) =>
    Math.abs(value - target) < Math.abs(closest - target) ? value : closest
  );
}

export function pickThinking(
  options: readonly ThinkingLevel[],
  preferred: readonly ThinkingLevel[],
  fallback: ThinkingLevel
): ThinkingLevel {
  return (
    preferred.find((level) => level === "off" || options.includes(level)) ??
    fallback
  );
}

export type DualModelPresetModel = Pick<
  ModelConfig,
  "defaultThinkingLevel" | "thinkingLevelOptions" | "temperatureOptions"
>;

export interface DualModelPresetSettings {
  thinkingLevel: ThinkingLevel;
  temperature?: number;
}

export function resolveDualModelPreset(
  kind: DualModelKind,
  presetId: string,
  model: DualModelPresetModel
): DualModelPresetSettings {
  if (kind === "planning") {
    const preferred =
      presetId === "deep"
        ? (["high", "xhigh", "medium", "low", "minimal"] as const)
        : presetId === "balanced"
          ? (["medium", "low", "high", "minimal"] as const)
          : null;
    return {
      thinkingLevel: preferred
        ? pickThinking(
            model.thinkingLevelOptions,
            preferred,
            model.defaultThinkingLevel
          )
        : model.defaultThinkingLevel
    };
  }

  if (presetId === "vivid" || presetId === "steady") {
    const temperature = pickClosestTemperature(
      model.temperatureOptions,
      presetId === "vivid" ? 0.9 : 0.7
    );
    return {
      thinkingLevel: "off",
      ...(temperature === undefined ? {} : { temperature })
    };
  }
  if (presetId === "logic") {
    return {
      thinkingLevel: pickThinking(
        model.thinkingLevelOptions,
        ["low", "minimal", "medium"],
        model.defaultThinkingLevel
      )
    };
  }
  return { thinkingLevel: model.defaultThinkingLevel };
}

export function detectDualModelPreset(
  kind: DualModelKind,
  slot: DualModelPresetSettings,
  model: DualModelPresetModel
): DualModelPresetId {
  const ids =
    kind === "planning"
      ? (["deep", "balanced"] as const)
      : (["vivid", "steady", "logic"] as const);
  for (const id of ids) {
    const resolved = resolveDualModelPreset(kind, id, model);
    if (
      resolved.thinkingLevel === slot.thinkingLevel &&
      (resolved.temperature === undefined ||
        resolved.temperature === slot.temperature)
    )
      return id;
  }
  return "custom";
}

export function defaultSlotForDualModel(
  kind: DualModelKind,
  model: ModelConfig
): DualModelPresetSettings {
  return resolveDualModelPreset(
    kind,
    kind === "planning" ? "deep" : "vivid",
    model
  );
}

export function resolveFastReviewPreset(
  model: DualModelPresetModel
): DualModelPresetSettings {
  return {
    thinkingLevel: pickThinking(
      model.thinkingLevelOptions,
      ["low", "minimal", "medium"],
      model.defaultThinkingLevel
    )
  };
}

export function isReviewerTeamMember(member: {
  id: string;
  name: string;
}): boolean {
  return /(?:reader_critic|review_editor|quality_review|审稿|审校|完读率|毒点)/iu.test(
    `${member.id} ${member.name}`
  );
}

export function isLightweightDraftingModel(
  model:
    | (Pick<ModelConfig, "id"> & { name?: string; label?: string })
    | undefined
    | null
): boolean {
  return Boolean(
    model &&
    /(?:^|[\s._/-])(flash|mini|lite|haiku|nano|instant)(?:$|[\s._/-])/iu.test(
      `${model.id} ${model.name ?? model.label ?? ""}`
    )
  );
}

export function dualModelPresetApplicationHint(
  locale: string,
  kind: DualModelKind,
  settings: DualModelPresetSettings
): string {
  const isEnglish = locale.toLowerCase().startsWith("en");
  if (settings.thinkingLevel === "off") {
    const prefix = isEnglish ? "Thinking off" : "关闭思考";
    return settings.temperature === undefined
      ? prefix
      : `${prefix} · ${isEnglish ? "temperature" : "温度"} ${settings.temperature}`;
  }
  return `${isEnglish ? "Thinking" : "思考"} ${settings.thinkingLevel}`;
}
