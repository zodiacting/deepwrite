export type AntiAiMode = "display" | "gate" | "fix";

export const ANTI_AI_MODE: AntiAiMode = "display";

export function parseAntiAiMode(value?: string | null): AntiAiMode {
  return value === "gate" || value === "fix" || value === "display"
    ? value
    : ANTI_AI_MODE;
}

export function antiAiModeLabel(mode: AntiAiMode, english: boolean): string {
  return english
    ? {
        display: "display only",
        gate: "submission check",
        fix: "paragraph fixes"
      }[mode]
    : { display: "只显示", gate: "交稿自检", fix: "段落微修" }[mode];
}

export function shouldRunLocalPolish(mode?: AntiAiMode): boolean {
  return mode === "fix";
}
