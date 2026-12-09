import {
  buildShortWorkspaceTools,
  buildScriptWorkspaceTools
} from "./short-agent-tools";
import { writingInput } from "./subagent-workspace-handoff.test-support";
import { toolByName } from "./short-agent-tools.test-support";
import {
  buildLongWorkspaceTools,
  documentExecutor,
  fixtureIndex,
  profile,
  workspace
} from "./long-agent-tools.test-support";
import { vi } from "vitest";
import { describe, expect, it } from "vitest";
import {
  buildProseLocalPolishRequest,
  validateProseLocalPolishPatch
} from "./prose-local-polish";

const before = "他眼神微眯，数出300元，问道：“够吗？”";
const after = "他眯起眼睛，数出300元，问道：“够吗？”";
const text = `\r\n第1章 回家\r\n\r\n  ${before}\r\n\r\n钱还搁在桌上。\r\n`;
const patch = (
  replacement: string,
  paragraph = 1,
  original = `  ${before}`
) => ({
  edits: [{ paragraph, before: original, after: replacement }]
});

describe("local prose patch", () => {
  it("uses audit row numbers and leaves the title, indentation and separators intact", () => {
    expect(buildProseLocalPolishRequest(text)?.targets[0]).toMatchObject({
      paragraph: 1,
      before: `  ${before}`
    });
    expect(validateProseLocalPolishPatch(text, patch(after))).toEqual({
      ok: true,
      text: text.replace(before, after)
    });
  });

  it.each([
    patch(after, 2),
    patch(after, 1, before),
    patch(after.replace("300", "500")),
    patch(after.replace("“够吗？”", "他问钱是否够")),
    patch(after.replace("问道", "喊道")),
    patch(after.replace("眯起", "\n眯起")),
    patch(before),
    { edits: [...patch(after).edits, ...patch(after).edits] }
  ])("rejects an unsafe or ineffective patch", (candidate) => {
    expect(validateProseLocalPolishPatch(text, candidate).ok).toBe(false);
  });
});

it("preserves ordinary Chinese names, objects and actions", () => {
  const before = "林岚眼神微眯，拿出钥匙。";
  for (const after of [
    "赵敏眯起眼睛，拿出钥匙。",
    "林岚眯起眼睛，拿出手枪。",
    "林岚眯起眼睛，扔掉钥匙。"
  ]) {
    expect(
      validateProseLocalPolishPatch(before, {
        edits: [{ paragraph: 1, before, after }]
      }).ok
    ).toBe(false);
  }
  expect(
    validateProseLocalPolishPatch(before, {
      edits: [{ paragraph: 1, before, after: "林岚眯起眼睛，拿出钥匙。" }]
    }).ok
  ).toBe(true);
});

it.each(["display", "gate", "fix"] as const)(
  "checks %s at the real short create and edit boundary",
  async (mode) => {
    const input = writingInput("short");
    const run = vi.fn(async (text: string) => ({ ok: true as const, text }));
    const tools = buildShortWorkspaceTools({
      workspace: input.workspaceContext!.shortWorkspace!,
      profile: input.agentProfile!,
      antiAiMode: mode,
      localPolishRunner: run
    });
    const read = toolByName(tools, "read"),
      edit = toolByName(tools, "edit"),
      create = toolByName(tools, "create");
    await read.execute("read", {
      kind: "draft_section",
      id: "section-1",
      document: "body"
    });
    await edit.execute("edit", {
      kind: "draft_section",
      id: "section-1",
      document: "body",
      content: "林岚眯起眼睛，拿出钥匙。",
      overwrite_mode: "replace_all"
    });
    await create.execute("create", {
      kind: "draft_section",
      meta: { title: "二" },
      content: "许宁拿出钥匙。"
    });
    expect(run).toHaveBeenCalledTimes(mode === "fix" ? 2 : 0);
  }
);
it("stops long prose proposals when local repair fails and skips cards", async () => {
  const index = fixtureIndex();
  const run = vi.fn(async () => ({ ok: false as const, reason: "blocked" }));
  const tools = buildLongWorkspaceTools({
    workspace: workspace("long", "plot_design", "chapter_one"),
    profile: profile("long"),
    sessionId: "s",
    runId: "r",
    executor: documentExecutor(index, {}),
    antiAiMode: "fix",
    localPolishRunner: run
  });
  const read = toolByName(tools, "read"),
    edit = toolByName(tools, "edit");
  await read.execute("r", { id: "chapter_one", document: "body" });
  const result = await edit.execute("e", {
    id: "chapter_one",
    document: "body",
    content: "林岚眼神微眯，拿出钥匙。",
    overwrite_mode: "replace_all"
  });
  expect(result.details).toMatchObject({ kind: "none" });
  expect(JSON.stringify(result)).toContain("blocked");
  expect(run).toHaveBeenCalledTimes(1);
});
it("never polishes screenplay creation", async () => {
  const input = writingInput("script");
  const run = vi.fn();
  const tools = buildScriptWorkspaceTools({
    workspace: input.workspaceContext!.scriptWorkspace!,
    profile: input.scriptAgentProfile!,
    antiAiMode: "fix",
    localPolishRunner: run
  });
  await toolByName(tools, "create").execute("c", {
    kind: "draft_section",
    meta: { title: "二" },
    content: "1-1 日 内 房间\n人物：林岚\n△林岚拿出钥匙。"
  });
  expect(run).not.toHaveBeenCalled();
});
