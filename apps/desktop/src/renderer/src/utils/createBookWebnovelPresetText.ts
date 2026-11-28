import { getActiveLocale } from "../i18n";
import type { WebnovelTrackPresetId } from "./webnovelOnboardingPrompts";
import { webnovelOnboardingPrompt } from "./webnovelOnboardingPrompts";

export type CreateBookWebnovelPresetText = {
  title: string;
  summary: string;
  apply: string;
  track: string;
  modelsHeading: string;
  afterCreateHeading: string;
  thinkingDepth: string;
  temperature: string;
  thinkingOff: string;
  afterActions: {
    value: "start-chat" | "open-hub" | "workspace";
    label: string;
  }[];
  starterPrompts: {
    key: "starterOne" | "starterTwo" | "starterThree";
    label: string;
    prompt: string;
  }[];
  promptLabel: string;
  noModels: string;
  planningModel: string;
  draftingModel: string;
  autoSwitch: string;
  submitStartChat: string;
  submitOpenHub: string;
  dualModelSummary(planning: string | null, drafting: string | null): string;
  options: { value: Exclude<WebnovelTrackPresetId, "none">; label: string }[];
};

export function getCreateBookWebnovelPresetText(): CreateBookWebnovelPresetText {
  const locale = getActiveLocale() === "en-US" ? "en-US" : "zh-CN";
  if (locale === "en-US")
    return {
      title: "Commercial web-novel preset",
      summary:
        "Keeps your chosen team and skills; otherwise binds recommended cloud defaults, initializes dual models, and writes a track and style anchor.",
      apply: "Apply preset after creation",
      track: "Commercial track",
      modelsHeading: "Planning and drafting models",
      afterCreateHeading: "After creation",
      thinkingDepth: "Thinking depth",
      temperature: "Temperature",
      thinkingOff: "Off",
      afterActions: [
        {
          value: "start-chat",
          label: "Create, send an opening prompt, and start the conversation"
        },
        {
          value: "open-hub",
          label: "Create and open Workflow Hub to add a local sample"
        },
        {
          value: "workspace",
          label: "Create only and enter the blank workspace"
        }
      ],
      starterPrompts: ["starterOne", "starterTwo", "starterThree"].map(
        (key, index) => ({
          key: key as "starterOne" | "starterTwo" | "starterThree",
          label: [
            "Set the core hook and opening chapters",
            "Plan the five beats of chapter 1",
            "Draft chapter 1"
          ][index]!,
          prompt: webnovelOnboardingPrompt(
            locale,
            key as "starterOne" | "starterTwo" | "starterThree"
          )
        })
      ),
      promptLabel: "Opening prompt",
      noModels:
        "No models are available. Configure models in Settings to adjust this later.",
      planningModel: "Planning / review model",
      draftingModel: "Drafting / polishing model",
      autoSwitch: "Switch models automatically by stage",
      submitStartChat: "Create & Start Chat",
      submitOpenHub: "Create & Open Workflow Hub",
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
    modelsHeading: "同窗双模型配置",
    afterCreateHeading: "开书起手引导",
    thinkingDepth: "思考深度",
    temperature: "温度",
    thinkingOff: "关闭",
    afterActions: [
      { value: "start-chat", label: "创建后直接发送开场提示，立即开始对话" },
      {
        value: "open-hub",
        label: "创建后打开『创作流程台』，先贴本地样章写冷启动指纹"
      },
      { value: "workspace", label: "仅创建作品，直接进入空白工作区" }
    ],
    starterPrompts: ["starterOne", "starterTwo", "starterThree"].map(
      (key, index) => ({
        key: key as "starterOne" | "starterTwo" | "starterThree",
        label: [
          "定核心卖点与黄金三章",
          "拆第 1 章五拍章卡",
          "直接写第 1 章正文"
        ][index]!,
        prompt: webnovelOnboardingPrompt(
          locale,
          key as "starterOne" | "starterTwo" | "starterThree"
        )
      })
    ),
    promptLabel: "开场提示",
    noModels: "暂无可用模型，可在设置配置后再调整",
    planningModel: "规划 / 审稿模型",
    draftingModel: "正文 / 润色模型",
    autoSwitch: "按阶段自动切换模型",
    submitStartChat: "创建并开始对话",
    submitOpenHub: "创建并进入流程台",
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
