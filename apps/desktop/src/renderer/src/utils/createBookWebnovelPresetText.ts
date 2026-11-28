import { getActiveLocale } from "../i18n";
import type { WebnovelTrackPresetId } from "./webnovelOnboardingPrompts";

export type CreateBookWebnovelPresetText = {
  title: string;
  summary: string;
  apply: string;
  track: string;
  openHub: string;
  dualModelSummary(planning: string | null, drafting: string | null): string;
  options: { value: Exclude<WebnovelTrackPresetId, "none">; label: string }[];
};

export function getCreateBookWebnovelPresetText(): CreateBookWebnovelPresetText {
  if (getActiveLocale() === "en-US")
    return {
      title: "Commercial web-novel preset",
      summary:
        "Keeps your chosen team and skills; otherwise binds recommended cloud defaults, initializes dual models, and writes a track and style anchor.",
      apply: "Apply preset after creation",
      track: "Commercial track",
      openHub:
        "Open Workflow Hub after creation for a local sample fingerprint",
      dualModelSummary(planning, drafting) {
        return planning || drafting
          ? `Current dual models: planning ${planning || "Not set"} / drafting ${drafting || "Not set"}`
          : "Current dual models: not set (recommended defaults apply after creation; edit anytime in Workflow Hub)";
      },
      options: [
        { value: "fanqie_fast", label: "Fast serial" },
        { value: "qidian_serial", label: "Long serial" },
        { value: "female_emotion", label: "Emotion-led" },
        { value: "short_twist", label: "Twist-driven short fiction" }
      ]
    };
  return {
    title: "网文商业预设",
    summary:
      "保留已选团队和技能；未选择时绑定推荐云端默认项，并初始化双模型、赛道规则与文风锚点。",
    apply: "创建后应用预设",
    track: "商业赛道",
    openHub: "创建后打开创作流程台，粘贴本地样章生成节奏指纹",
    dualModelSummary(planning, drafting) {
      return planning || drafting
        ? `当前双模型：规划 ${planning || "未指定"} / 正文 ${drafting || "未指定"}`
        : "当前双模型：暂未指定（创建后自动套用推荐双模型，可在流程台随时修改）";
    },
    options: [
      { value: "fanqie_fast", label: "番茄快节奏" },
      { value: "qidian_serial", label: "起点长线" },
      { value: "female_emotion", label: "女频强情绪" },
      { value: "short_twist", label: "短篇反转" }
    ]
  };
}
