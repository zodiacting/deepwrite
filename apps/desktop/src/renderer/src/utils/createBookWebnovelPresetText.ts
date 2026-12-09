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
  submitStart: string;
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
      advanced: "Advanced settings (preset toggle, materials and cloud skills)",
      autoSummary(genre, enabled, suiteLabel) {
        return enabled
          ? `Built-in “${genre}”${suiteLabel ? ` (${suiteLabel})` : ""} pacing references enabled (automatic reader review and polish after drafting)`
          : "Built-in pacing references are off";
      },
      suiteOptions,
      defaultSuiteFor: resolveGenreSuiteProfile,
      submitStart: "Create and start writing",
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
    advanced: "高级自定义（预设开关 / 素材库 / 云端技能）",
    autoSummary(genre, enabled, suiteLabel) {
      return enabled
        ? `自动启用内置「${genre}」${suiteLabel ? `（${suiteLabel}）` : ""}爆款节奏参考库（写完自动追读审稿润色）`
        : "已关闭内置爆款节奏参考库";
    },
    suiteOptions,
    defaultSuiteFor: resolveGenreSuiteProfile,
    submitStart: "创建并开始创作",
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
