export const WEBNOVEL_POLISH_ACTIONS = [
  "de_ai_voice",
  "sharpen_dialogue",
  "expand_scene_detail",
  "rewrite_ending_hook",
  "set_style_anchor"
] as const;

export type WebnovelPolishAction = (typeof WEBNOVEL_POLISH_ACTIONS)[number];
export type WebnovelRewriteAction = Exclude<
  WebnovelPolishAction,
  "set_style_anchor"
>;

export function webnovelEndingExcerpt(content: string): string {
  return Array.from(content.trimEnd()).slice(-400).join("");
}
