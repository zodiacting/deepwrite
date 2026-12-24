import { expect, it } from "vitest";
import { guidePrompt, writingGuide } from "../utils/longWritingGuide";

it("keeps the retired standalone fusion step out of long planning", async () => {
  for (const en of [false, true]) {
    const steps = writingGuide(en);
    expect(steps.map((step) => step.id)).not.toContain("fusion");
    const idea = steps.find((step) => step.id === "idea");
    expect(idea).toBeDefined();
    const prompt = await guidePrompt(idea!, en, "Start with the book premise.");
    expect(prompt).toContain(en ? "Novel guide" : "长篇向导");
    expect(prompt).not.toContain("融合参考书");
  }
});
