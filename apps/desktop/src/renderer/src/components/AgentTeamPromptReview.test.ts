import { createSSRApp } from "vue";
import { renderToString } from "vue/server-renderer";
import { describe, expect, it } from "vitest";
import type { AgentTeamPromptReview } from "@maomaoxiezuo/contracts";
import Review from "./AgentTeamPromptReview.vue";

const review: AgentTeamPromptReview = {
  teamId: "team",
  memberId: "editor",
  parentAgentId: "short",
  scope: { bookId: "book", bookType: "short" },
  summary: "调整提示词",
  previousPrompt: "原有提示词",
  prompt: "新提示词",
  teamName: "测试团队",
  memberName: "校对成员",
  enabledAsDefault: true,
  boundBookCount: 2
};
describe("scoped team prompt review", () => {
  it("shows the prompt diff and its shared scope", async () => {
    const html = await renderToString(
      createSSRApp(Review, { review, requestId: "review" })
    );
    expect(html).toContain("原有提示词");
    expect(html).toContain("新提示词");
    expect(html).toContain("测试团队 / 校对成员");
    expect(html).toContain("2");
  });
});
