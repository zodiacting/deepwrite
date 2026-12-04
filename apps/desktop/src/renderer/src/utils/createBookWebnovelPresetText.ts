import { getActiveLocale } from "../i18n";
import {
  genreSuitesForSelection,
  resolveGenreSuiteProfile,
  type WebnovelGenreSuiteProfile,
  type WebnovelTrackPresetId
} from "./webnovelGenreSuites";
import type { WebnovelNarrativeMode } from "@maomaoxiezuo/contracts/renderer";

export type CreateBookWebnovelPresetText = {
  title: string;
  genreSuiteLabel: string;
  track: string;
  narrativeModeLabel: string;
  narrativeModeHint(mode: WebnovelNarrativeMode): string;
  adjustModels: string;
  advanced: string;
  autoSummary(genre: string, enabled: boolean, suiteLabel?: string): string;
  suiteOptions(
    workspaceType: "short" | "long",
    genre: string
  ): { value: string; label: string; description: string }[];
  defaultSuiteFor(
    workspaceType: "short" | "long",
    genre: string,
    suiteId?: string | null
  ): WebnovelGenreSuiteProfile;
  thinkingDepth: string;
  temperature: string;
  thinkingOff: string;
  noModels: string;
  planningModel: string;
  draftingModel: string;
  autoSwitch: string;
  submitStart: string;
  dualModelSummary(planning: string | null, drafting: string | null): string;
  options: {
    value: Exclude<WebnovelTrackPresetId, "none">;
    label: string;
    description: string;
  }[];
  narrativeModeOptions: { value: WebnovelNarrativeMode; label: string }[];
};

export function getCreateBookWebnovelPresetText(): CreateBookWebnovelPresetText {
  const locale = getActiveLocale() === "en-US" ? "en-US" : "zh-CN";
  const suiteOptions = (workspaceType: "short" | "long", genre: string) =>
    genreSuitesForSelection(workspaceType, genre).map((suite) => ({
      value: suite.id,
      label: suite.label[locale],
      description: suite.hint[locale]
    }));
  if (locale === "en-US")
    return {
      title: "Commercial web-novel preset",
      genreSuiteLabel: "Sub-genre & opening suite",
      track: "Pacing & opening engine",
      narrativeModeLabel: "Narrative track",
      narrativeModeHint(mode) {
        return mode === "shortdrama_adapted"
          ? "Default: protagonist-led limited POV and visible agency."
          : "Planned multi-POV and slower setup are allowed with clear boundaries.";
      },
      adjustModels: "Adjust dual models",
      advanced:
        "Advanced settings (preset toggle, libraries, cloud skills, team)",
      autoSummary(genre, enabled, suiteLabel) {
        return enabled
          ? `Built-in “${genre}”${suiteLabel ? ` (${suiteLabel})` : ""} pacing references and editorial room enabled (automatic reader review and polish after drafting)`
          : "Built-in pacing references and editorial room are off";
      },
      suiteOptions,
      defaultSuiteFor: resolveGenreSuiteProfile,
      thinkingDepth: "Thinking depth",
      temperature: "Temperature",
      thinkingOff: "Off",
      noModels:
        "No models are available. Configure models in Settings to adjust this later.",
      planningModel: "Planning / review model",
      draftingModel: "Drafting / polishing model",
      autoSwitch: "Switch models automatically by stage and team mode",
      submitStart: "Create and start writing",
      dualModelSummary(planning, drafting) {
        return planning || drafting
          ? `Models: planning ${planning || "Not set"} / drafting ${drafting || "Not set"}`
          : "Dual models: recommended defaults apply after creation";
      },
      options: [
        {
          value: "craft_farming",
          label: "Craft & survival-ledger progression",
          description:
            "Zero forced fights; daily bills, crafting feedback & smart trades"
        },
        {
          value: "brainhole_light",
          label: "Brainhole & light-comedy contrast",
          description:
            "Ironic mechanics, chill choices, and comedic bystander/chat reactions"
        },
        {
          value: "qidian_serial",
          label: "Mystery & steady long-form serial",
          description:
            "Eerie anomalies, clue deduction, scholarly debate & steady worldbuilding"
        },
        {
          value: "fanqie_fast",
          label: "High-conflict fast payoff",
          description:
            "60-char crisis contrast, trump-card turnarounds & decisive counter-strikes"
        },
        {
          value: "female_emotion",
          label: "High-tension emotion & romance",
          description:
            "Micro-sensory push-pull, sovereign female lead & sweet debriefs"
        },
        {
          value: "short_twist",
          label: "Twist-driven short fiction",
          description:
            "500-char grounding, 1,500-char paywall cliffhanger & crisp ending"
        }
      ],
      narrativeModeOptions: [
        { value: "shortdrama_adapted", label: "Short-drama adapted (default)" },
        { value: "standard_webnovel", label: "Standard web novel" }
      ]
    };
  return {
    title: "网文商业预设与云端套件自动绑定",
    genreSuiteLabel: "题材细分与开篇套件",
    track: "开篇节奏与驱动引擎",
    narrativeModeLabel: "创作轨道",
    narrativeModeHint(mode) {
      return mode === "shortdrama_adapted"
        ? "默认短剧改编向：主角主动推进，叙事锚定主角视角。"
        : "正常网文向：可按题材安排多视角与慢热铺垫。";
    },
    adjustModels: "调整双模型",
    advanced: "高级自定义（预设开关 / 素材库 / 云端技能 / 云端团队）",
    autoSummary(genre, enabled, suiteLabel) {
      return enabled
        ? `自动启用内置「${genre}」${suiteLabel ? `（${suiteLabel}）` : ""}爆款节奏参考库与编辑室（写完自动追读审稿润色）`
        : "已关闭内置爆款节奏参考库与编辑室";
    },
    suiteOptions,
    defaultSuiteFor: resolveGenreSuiteProfile,
    thinkingDepth: "思考深度",
    temperature: "温度",
    thinkingOff: "关闭",
    noModels: "暂无可用模型，可在设置配置后再调整",
    planningModel: "规划 / 审稿模型",
    draftingModel: "正文 / 润色模型",
    autoSwitch: "按阶段与团队模式自动切换模型",
    submitStart: "创建并开始创作",
    dualModelSummary(planning, drafting) {
      return planning || drafting
        ? `当前模型分工：规划 ${planning || "未指定"} / 正文 ${drafting || "未指定"}`
        : "双模型：创建后自动套用推荐配置";
    },
    options: [
      {
        value: "craft_farming",
        label: "经营手艺发育流（生存细账 · 造物基建）",
        description: "零强行死斗，靠日常切口、扣费细账与手搓/经营正反馈推进"
      },
      {
        value: "brainhole_light",
        label: "脑洞反差轻喜流（摆烂整活 · 吃瓜迪化）",
        description: "身份机制错位、松弛反内卷与弹幕/同行破防回声"
      },
      {
        value: "qidian_serial",
        label: "悬念苟道长线流（异常探秘 · 稳健布局）",
        description: "民俗刑侦剥笋、儒道文战或长生稳健发育，层层展开世界观"
      },
      {
        value: "fanqie_fast",
        label: "强冲突快爽流（危机反差 · 当场破局）",
        description: "60字危机贴脸、底牌反制与干脆打脸，适合杀伐/高武/死考"
      },
      {
        value: "female_emotion",
        label: "女频高张力情绪流（宿命推拉 · 女主主权）",
        description: "微观感官拉扯、清醒设局反杀与高潮后高糖复盘章"
      },
      {
        value: "short_twist",
        label: "短篇反转爆点流（前500字立局 · 1500字卡点）",
        description: "刺痛或反差入局、铁证露角半秒断节、冷冽定格零鸡汤"
      }
    ],
    narrativeModeOptions: [
      { value: "shortdrama_adapted", label: "短剧改编向（默认）" },
      { value: "standard_webnovel", label: "正常网文向" }
    ]
  };
}
