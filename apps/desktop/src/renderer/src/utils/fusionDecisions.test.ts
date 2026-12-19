import { expect, it } from "vitest";
import {
  FusionDecisionsSchema,
  type FusionDecision
} from "@maomaoxiezuo/contracts/renderer";
import {
  authorTurns,
  competingChoice,
  parseReview,
  reviewPrompt
} from "./fusionDecisions";
import {
  emptyIdea,
  incubatorHandoff,
  incubatorPrompt
} from "./fusionIncubator";
const draft = {
  ...emptyIdea,
  title: "掌柜",
  synopsis: "药铺在一夜之间换了主人"
};
const turns = ["让她重生", "保留这个女主，但要改成原生古人，原先的路线别丢"];
const source = { source: 2, quote: "改成原生古人", conflict: "先前重生" };
const choice = {
  topic: "来历",
  text: "原生古人",
  status: "confirmed",
  ...source
};
const edit = {
  field: "synopsis",
  value: "她是从未离开过故乡的掌柜",
  ...source
};
const valid = { decisions: [choice], edits: [edit] };
it("projects recent plain author messages only, in order, without system-generated prompts, traces, quotes, attachments or live output", () => {
  const m = {
    role: "user" as const,
    createdAt: "now",
    content: "选择A的女主",
    id: "x",
    thinking: "hidden"
  };
  const list = authorTurns([
    m,
    { ...m, content: "AI确认了", role: "assistant" },
    { ...m, activityOnly: true },
    { ...m, status: "stopped" },
    { ...m, status: "error" },
    { ...m, status: "streaming" },
    {
      ...m,
      attachments: [
        {
          id: "x",
          name: "book.txt",
          kind: "text",
          mediaType: "text/plain",
          size: 1
        }
      ]
    },
    ...[
      "【长篇向导 · 融梗试推】\n来源原文",
      "[Novel guide · Idea fusion]",
      '{"chapterCard":"原著"}',
      "正文摘录：原文",
      "a".repeat(1201),
      "最后选择B的背景"
    ].map((content) => ({ ...m, content }))
  ]);
  expect(list).toEqual(["选择A的女主", "最后选择B的背景"]);
  expect(
    authorTurns(
      Array.from({ length: 14 }, (_, i) => ({ ...m, content: String(i) }))
    )
  ).toEqual(Array.from({ length: 12 }, (_, i) => String(i + 2)));
  expect(reviewPrompt(draft, [], list, false)).not.toContain("hidden");
  expect(
    reviewPrompt(draft, [], Array(6).fill("a".repeat(1100)), false)
  ).toBeUndefined();
  expect(reviewPrompt(draft, [], ["【长篇向导"], true)).toBeUndefined();
  expect(reviewPrompt(draft, [], [], false)).toBeUndefined();
});
it("binds every decision and proposed field to an author turn and rejects the entire malformed result", () => {
  expect(parseReview(JSON.stringify(valid), turns)).toEqual(valid);
  for (const value of [
    { ...valid, history: turns },
    { ...valid, edits: [edit, edit] },
    { ...valid, edits: [{ ...edit, field: "title" }] },
    { ...valid, edits: [{ ...edit, value: "字".repeat(5001) }] },
    ...[
      { source: 1 },
      { source: 3 },
      { quote: "虚构的选择" },
      { quote: "" },
      { status: "selected" },
      { toolCalls: [] },
      { text: "字".repeat(321) }
    ].map((patch) => ({ ...valid, decisions: [{ ...choice, ...patch }] }))
  ]) {
    expect(parseReview(JSON.stringify(value), turns)).toBeUndefined();
  }
  for (const text of ["继续", "D", "OK"])
    expect(
      parseReview(
        JSON.stringify({ decisions: [{ ...choice, quote: text }], edits: [] }),
        [turns[0]!, text]
      )
    ).toBeUndefined();
  expect(
    parseReview("```json\n" + JSON.stringify(valid) + "\n```", turns)
  ).toBeUndefined();
  expect(parseReview("字".repeat(60001), turns)).toBeUndefined();
});
it("keeps alternatives out of trial and handoff, preserves vetoes and open issues without approving book writes", () => {
  const rows: FusionDecision[] = [
    { topic: "来历", text: "原生古人", status: "confirmed" },
    { topic: "来历", text: "轮回旧案", status: "alternative" },
    { topic: "能力", text: "读心术", status: "rejected" },
    { topic: "感情", text: "未决婚约", status: "pending" }
  ];
  expect(FusionDecisionsSchema.safeParse(rows).success).toBe(true);
  const next: FusionDecision = {
    topic: "来 历",
    text: "转世",
    status: "confirmed"
  };
  expect(competingChoice(rows, next)).toBe(rows[0]);
  expect(competingChoice(rows, { ...rows[2]!, status: "confirmed" })).toBe(
    rows[2]
  );
  expect(FusionDecisionsSchema.safeParse([...rows, next]).success).toBe(false);
  for (const en of [true, false]) {
    const handoff = incubatorHandoff(draft, { title: "另一本书" }, en, rows);
    expect(handoff).toContain("book_line");
    for (const prompt of [
      handoff,
      incubatorPrompt(draft, "remix", "", en, rows)
    ]) {
      expect(prompt).toContain("原生古人");
      expect(prompt).not.toContain("轮回旧案");
      expect(prompt).toContain("读心术");
      expect(prompt).toContain("未决婚约");
    }
  }
});
