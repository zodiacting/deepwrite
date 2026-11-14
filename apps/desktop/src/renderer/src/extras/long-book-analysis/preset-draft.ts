import type { LongBookAnalysisPreset } from "@maomaoxiezuo/contracts/renderer";

export function cloneLongBookAnalysisPreset(
  preset: LongBookAnalysisPreset
): LongBookAnalysisPreset {
  return {
    ...preset,
    output: { ...preset.output }
  };
}
