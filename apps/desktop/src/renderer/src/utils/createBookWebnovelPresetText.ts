import { getActiveLocale } from "../i18n";
import type { WebnovelTrackPresetId } from "./webnovelOnboardingPrompts";
import type { WebnovelNarrativeMode } from "@maomaoxiezuo/contracts/renderer";

export type CreateBookWebnovelPresetText = {
  title: string;
  track: string;
  narrativeModeLabel: string;
  narrativeModeHint(mode: WebnovelNarrativeMode): string;
  adjustModels: string;
  advanced: string;
  autoSummary(genre: string, enabled: boolean): string;
  thinkingDepth: string;
  temperature: string;
  thinkingOff: string;
  noModels: string;
  planningModel: string;
  draftingModel: string;
  autoSwitch: string;
  submitStart: string;
  dualModelSummary(planning: string | null, drafting: string | null): string;
  options: { value: Exclude<WebnovelTrackPresetId, "none">; label: string }[];
  narrativeModeOptions: { value: WebnovelNarrativeMode; label: string }[];
};

export function getCreateBookWebnovelPresetText(): CreateBookWebnovelPresetText {
  const locale = getActiveLocale() === "en-US" ? "en-US" : "zh-CN";
  if (locale === "en-US")
    return {
      title: "Commercial web-novel preset",
      track: "Commercial track",
      narrativeModeLabel: "Narrative track",
      narrativeModeHint(mode) {
        return mode === "shortdrama_adapted"
          ? "Default: protagonist-led limited POV and visible agency."
          : "Planned multi-POV and slower setup are allowed with clear boundaries.";
      },
      adjustModels: "Adjust dual models",
      advanced: "Advanced settings (track, libraries, cloud skills, team)",
      autoSummary(genre, enabled) {
        return enabled
          ? `Built-in “${genre}” pacing references and editorial room enabled (automatic reader review and polish after drafting)`
          : "Built-in pacing references and editorial room are off";
      },
      thinkingDepth: "Thinking depth",
      temperature: "Temperature",
      thinkingOff: "Off",
      noModels:
        "No models are available. Configure models in Settings to adjust this later.",
      planningModel: "Planning / review model",
      draftingModel: "Drafting / polishing model",
      autoSwitch: "Switch models automatically by stage",
      submitStart: "Create and start writing",
      dualModelSummary(planning, drafting) {
        return planning || drafting
          ? `Dual models: planning ${planning || "Not set"} / drafting ${drafting || "Not set"}`
          : "Dual models: recommended defaults apply after creation";
      },
      options: [
        { value: "fanqie_fast", label: "Fast serial" },
        { value: "qidian_serial", label: "Long serial" },
        { value: "female_emotion", label: "Emotion-led" },
        { value: "short_twist", label: "Twist-driven short fiction" }
      ],
      narrativeModeOptions: [
        { value: "shortdrama_adapted", label: "Short-drama adapted (default)" },
        { value: "standard_webnovel", label: "Standard web novel" }
      ]
    };
  return {
    title: "网文商业预设",
    track: "商业赛道",
    narrativeModeLabel: "创作轨道",
    narrativeModeHint(mode) {
      return mode === "shortdrama_adapted"
        ? "默认短剧改编向：主角主动推进，叙事锚定主角视角。"
        : "正常网文向：可按题材安排多视角与慢热铺垫。";
    },
    adjustModels: "调整双模型",
    advanced: "高级自定义（赛道微调 / 素材库 / 云端技能 / 云端团队）",
    autoSummary(genre, enabled) {
      return enabled
        ? `自动启用内置「${genre}」爆款节奏参考库与编辑室（写完自动追读审稿润色）`
        : "已关闭内置爆款节奏参考库与编辑室";
    },
    thinkingDepth: "思考深度",
    temperature: "温度",
    thinkingOff: "关闭",
    noModels: "暂无可用模型，可在设置配置后再调整",
    planningModel: "规划 / 审稿模型",
    draftingModel: "正文 / 润色模型",
    autoSwitch: "按阶段自动切换模型",
    submitStart: "创建并开始创作",
    dualModelSummary(planning, drafting) {
      return planning || drafting
        ? `当前双模型：规划 ${planning || "未指定"} / 正文 ${drafting || "未指定"}`
        : "双模型：创建后自动套用推荐配置";
    },
    options: [
      { value: "fanqie_fast", label: "番茄快节奏" },
      { value: "qidian_serial", label: "起点长线" },
      { value: "female_emotion", label: "女频强情绪" },
      { value: "short_twist", label: "短篇反转" }
    ],
    narrativeModeOptions: [
      { value: "shortdrama_adapted", label: "短剧改编向（默认）" },
      { value: "standard_webnovel", label: "正常网文向" }
    ]
  };
}
