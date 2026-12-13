import { getActiveLocale } from "../i18n";
import {
  genreSuitesForSelection,
  resolveGenreSuiteProfile,
  type WebnovelGenreSuiteProfile
} from "./webnovelGenreSuites";
import type { WebnovelNarrativeMode } from "@maomaoxiezuo/contracts/renderer";

export type CreateBookWebnovelPresetText = {
  title: string;
  genreSuiteLabel: string;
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
  const narrativeModeOptions: CreateBookWebnovelPresetText["narrativeModeOptions"] =
    locale === "en-US"
      ? [
          { value: "shortdrama_adapted", label: "Short-drama adapted" },
          { value: "standard_webnovel", label: "Standard web novel" }
        ]
      : [
          { value: "shortdrama_adapted", label: "短剧改编向" },
          { value: "standard_webnovel", label: "正常网文向" }
        ];
  if (locale === "en-US")
    return {
      title: "Optional story direction",
      genreSuiteLabel: "Genre / optional direction",
      narrativeModeLabel: "Narrative perspective",
      narrativeModeHint(mode) {
        return mode === "shortdrama_adapted"
          ? "Protagonist-limited view; optional adaptation preference."
          : "Multi-viewpoint and slower setup are allowed.";
      },
      advanced:
        "Advanced settings (optional preset, materials and cloud skills)",
      autoSummary(genre, enabled, label) {
        return enabled
          ? `“${genre}”${label ? ` · ${label}` : ""} is an optional direction.`
          : "No direction selected.";
      },
      suiteOptions,
      defaultSuiteFor: resolveGenreSuiteProfile,
      submitStart: "Create and start writing",
      narrativeModeOptions
    };
  return {
    title: "可选故事方向",
    genreSuiteLabel: "题材 / 可选方向",
    narrativeModeLabel: "叙事视角",
    narrativeModeHint(mode) {
      return mode === "shortdrama_adapted"
        ? "主角限知视角与改编潜力偏好，可选。"
        : "允许按故事需要安排多视角与慢热铺垫。";
    },
    advanced: "高级设置（可选预设、素材库与云端技能）",
    autoSummary(genre, enabled, label) {
      return enabled
        ? `「${genre}」${label ? ` · ${label}` : ""}仅作为可选方向。`
        : "未指定故事方向。";
    },
    suiteOptions,
    defaultSuiteFor: resolveGenreSuiteProfile,
    submitStart: "创建并开始创作",
    narrativeModeOptions
  };
}
