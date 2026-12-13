import { expect, it } from "vitest";
import { guidePrompt, writingGuide } from "./longWritingGuide";

it("keeps voice trials comparative and never invents the author's selection", async () => {
  const step = writingGuide(false).find((item) => item.id === "voice");
  if (!step) throw new Error("voice step missing");
  const prompt = await guidePrompt(step, false, "只试读，不保存。");

  expect(prompt).toContain("严格给出 A、B 两段");
  expect(prompt).toContain("自然短句");
  expect(prompt).toContain("“但。”“话落。”这样的停顿单独成行");
  expect(prompt).toContain("不得声称作者已经选定");
  expect(prompt).toContain("最后明确询问作者哪段更接近");
  expect(prompt).toContain("只做本步");
});
