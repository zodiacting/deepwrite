import { expect, it } from "vitest";
import { ANTI_AI_MODE, antiAiModeLabel, parseAntiAiMode } from "./anti-ai-mode";

it.each([undefined, null, "", "off", "GATE"])("defaults for %s", (value) => {
  expect(parseAntiAiMode(value)).toBe(ANTI_AI_MODE);
  expect(ANTI_AI_MODE).toBe("display");
});

it.each([
  ["display", "只显示", "display only"],
  ["gate", "交稿自检", "submission check"],
  ["fix", "段落微修", "paragraph fixes"]
] as const)("labels %s in both locales", (value, zh, en) => {
  expect(parseAntiAiMode(value)).toBe(value);
  expect(antiAiModeLabel(value, false)).toBe(zh);
  expect(antiAiModeLabel(value, true)).toBe(en);
});
