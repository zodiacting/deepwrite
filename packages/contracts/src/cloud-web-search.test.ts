import { describe, expect, it } from "vitest";
import {
  CloudWebSearchRequestSchema,
  CloudWebSearchResponseSchema,
  isCloudWebSearchAvailable,
  isMaomaoWebSearchCompatible
} from "./cloud-web-search";

describe("cloud web search contracts", () => {
  it("uses a cloud account independently of model protocol", () => {
    expect(isMaomaoWebSearchCompatible({ provider: " MaOmAo " })).toBe(true);
    expect(isMaomaoWebSearchCompatible({ provider: "deepseek" })).toBe(false);
    expect(isMaomaoWebSearchCompatible(undefined)).toBe(false);
  });

  it("keeps legacy provider-native search alongside cloud search", () => {
    expect(
      isCloudWebSearchAvailable({
        provider: "maomao",
        api: "openai-completions"
      })
    ).toBe(true);
    expect(
      isCloudWebSearchAvailable({
        provider: "deepseek",
        api: "openai-responses"
      })
    ).toBe(true);
    expect(
      isCloudWebSearchAvailable({
        provider: "deepseek",
        api: "openai-completions"
      })
    ).toBe(false);
  });

  it("defaults count and measures the query in Unicode characters", () => {
    expect(
      CloudWebSearchRequestSchema.parse({ query: "  公开资料  " })
    ).toEqual({
      query: "公开资料",
      count: 5
    });
    expect(
      CloudWebSearchRequestSchema.safeParse({ query: "𠮷".repeat(128) }).success
    ).toBe(true);
    expect(
      CloudWebSearchRequestSchema.safeParse({ query: "𠮷".repeat(129) }).success
    ).toBe(false);
  });

  it.each([
    { query: " " },
    { query: "公开资料", count: 0 },
    { query: "公开资料", count: 11 },
    { query: "公开资料", count: 1.5 },
    { query: "公开资料", apiKey: "invalid-secret" },
    { query: "公开资料", question: "不允许原问题字段" }
  ])("rejects invalid or extra request fields: %j", (input) => {
    expect(CloudWebSearchRequestSchema.safeParse(input).success).toBe(false);
  });

  it.each([
    "javascript:alert(1)",
    "file:///private/example",
    "https://user:password@example.test/page"
  ])("rejects unsafe result URLs: %s", (url) => {
    expect(
      CloudWebSearchResponseSchema.safeParse({
        success: true,
        data: {
          query: "公开资料",
          results: [{ title: "页面", url, snippet: "摘要" }]
        }
      }).success
    ).toBe(false);
  });
});
