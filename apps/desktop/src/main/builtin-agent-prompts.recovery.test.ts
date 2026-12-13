import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import {
  builtinAgentPromptFor,
  isBuiltinAgentSystemPrompt,
  localizeAgentSystemPrompt
} from "./builtin-agent-prompts";
const released = JSON.parse(
  readFileSync(
    new URL("./builtin-agent-prompts.recovery-fixture.json", import.meta.url),
    "utf8"
  )
) as Record<"long" | "short", string>;
it.each(["long", "short"] as const)(
  "upgrades the actual 2.1.2 %s default but preserves author edits",
  (key) => {
    expect(isBuiltinAgentSystemPrompt(key, released[key])).toBe(true);
    expect(localizeAgentSystemPrompt(key, released[key], "zh-CN")).toBe(
      builtinAgentPromptFor(key, "zh-CN")
    );
    const custom = released[key] + "\n作者：保留我的长句。";
    expect(localizeAgentSystemPrompt(key, custom, "zh-CN")).toBe(custom);
  }
);
