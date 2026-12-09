import { expect, it, vi } from "vitest";
import { parseAntiAiMode, shouldRunLocalPolish } from "./anti-ai-mode";
import { createLocalPolishRunner } from "./prose-local-polish-runner";
import type { ProseLocalPolishRequest } from "@maomaoxiezuo/contracts";

const text = "他眼神微眯，数出300元。\n\n他眼神微眯，把钱推了回去。";

it.each([undefined, "display", "gate"])(
  "keeps %s mode out of local polish",
  (mode) => {
    expect(shouldRunLocalPolish(parseAntiAiMode(mode))).toBe(false);
  }
);

it("deduplicates concurrent requests for the same version and stops after two passes", async () => {
  const request = vi.fn(async ({ targets }: ProseLocalPolishRequest) => {
    const { before, paragraph } = targets[0]!;
    return {
      edits: [
        { before, paragraph, after: before.replace("眼神微眯", "眯起眼睛") }
      ]
    };
  });
  const run = createLocalPolishRunner(request);
  const [one, two] = await Promise.all([run(text, "v1"), run(text, "v1")]);
  expect(one.ok).toBe(true);
  expect(two).toEqual(one);
  expect(request).toHaveBeenCalledTimes(2);
});

it("returns a failure receipt when the patch does not clear the audit", async () => {
  const request = vi.fn(async ({ targets }: ProseLocalPolishRequest) => ({
    edits: [
      {
        paragraph: targets[0]?.paragraph,
        before: targets[0]?.before,
        after: targets[0]?.before
      }
    ]
  }));
  await expect(
    createLocalPolishRunner(request)(text, "v1")
  ).resolves.toMatchObject({ ok: false });
  expect(request).toHaveBeenCalledTimes(1);
});

it("rejects geometry-only failures without requesting a semantic rewrite", async () => {
  const request = vi.fn();
  const text = Array.from(
    { length: 40 },
    (_, i) => `${i}号柜子里摆着杯子。`
  ).join("\n");
  await expect(
    createLocalPolishRunner(request)(text, "r1")
  ).resolves.toMatchObject({ ok: false });
  expect(request).not.toHaveBeenCalled();
});

it("lets a duplicate waiter cancel without aborting the shared pass", async () => {
  let release!: (value: unknown) => void;
  const request = vi.fn(
    () =>
      new Promise<unknown>((resolve) => {
        release = resolve;
      })
  );
  const run = createLocalPolishRunner(request);
  const text = "林岚眼神微眯，拿出钥匙。";
  const first = run(text, "r1");
  const controller = new AbortController();
  const second = run(text, "r1", undefined, controller.signal);
  controller.abort(new Error("wait cancelled"));
  await expect(second).rejects.toThrow("wait cancelled");
  release({
    edits: [
      {
        paragraph: 1,
        before: text,
        after: text.replace("眼神微眯", "眯起眼睛")
      }
    ]
  });
  await expect(first).resolves.toMatchObject({ ok: true });
  expect(request).toHaveBeenCalledTimes(1);
});
