import { describe, expect, it } from "vitest";
import { readableLineupReply } from "./fusionLineupReview";

describe("readableLineupReply", () => {
  it("never exposes malformed structured JSON as the user-facing preview", () => {
    const raw = '{"title":"标题","genre":"年代文","hook":"开场",';
    const readable = readableLineupReply(raw);

    expect(readable).toContain("书名\n标题");
    expect(readable).toContain("开场\n开场");
    expect(readable).not.toBe(raw);
  });

  it("extracts fields from a fenced or prefixed partial reply", () => {
    const raw = `这是模型回复：\n\`\`\`json\n{"title":"标题","synopsis":"简介","units":[{"n":1,"setup":"铺垫","scene":"行动","payoff":"结果"}]`;
    const readable = readableLineupReply(raw);

    expect(readable).toContain("书名\n标题");
    expect(readable).toContain("简介\n简介");
    expect(readable).toContain(
      "第 1 段\n铺垫：铺垫\n人物行动：行动\n结果：结果"
    );
    expect(readable).not.toContain("```json");
  });
});
