import { expect, it } from "vitest";
import { mapRuns } from "../scripts/maomao-release/fusion-runs.mjs";
import {
  episodeData,
  traceSteps
} from "../scripts/maomao-release/fusion-transitions.mjs";
const positions = Array.from({ length: 59 }, (_, i) => i + 1);
const threads = [{ terms: ["修鞋", "借鞋"], move: "先做活再分钱" }];
it("keeps milestone cuts, protects reviewed spans from soft cuts and verifies counts on the source chapter", () => {
  const texts = [
    "",
    ...positions.map((n) => (n === 9 ? "修鞋修鞋修鞋" : "雨后街角遇到了她"))
  ];
  const path = { 2: {}, 9: { extra: true, span: [7, 12] }, 40: {} };
  const parts = mapRuns(texts, positions, threads, path, []);
  expect(parts).toEqual(mapRuns(texts, positions, threads, path, []));
  expect(
    parts.flatMap(([a, b]) => positions.filter((i) => a <= i && i <= b))
  ).toEqual(positions);
  expect(parts.map(([, b]) => b)).toEqual(expect.arrayContaining([2, 40, 59]));
  expect(parts.some(([a, b]) => a <= 7 && b >= 12)).toBe(true);
  expect(parts.flatMap(([, , h]) => h)).toEqual([
    [9, "修鞋", 3, "先做活再分钱"]
  ]);
  expect(parts.every(([a, b]) => b - a < 16)).toBe(true);
  expect(() =>
    mapRuns(texts, positions, threads, { 7: { span: [5, 60] } }, [])
  ).toThrow();
  expect(() => mapRuns(texts, positions, threads, { 99: {} }, [])).toThrow();
  expect(() =>
    mapRuns(texts, positions, [{ terms: [".*"] }], path, [])
  ).toThrow();
});
it("never guesses trace evidence from a different edition or from an unverified occurrence", () => {
  const work = "src-2b369e7a6839bbfeff6e";
  expect(traceSteps("other", { chapters: [] }, {})).toEqual([]);
  expect(() => traceSteps(work, { chapters: [] }, {})).toThrow(
    "Missing target"
  );
  expect(() => traceSteps(work, { chapters: [] }, { 113: {} })).toThrow(
    "Unverified"
  );
  const chapters = [];
  chapters[109] = { text: "拿不出这笔天文数字的货款".repeat(2) };
  expect(() => traceSteps(work, { chapters }, { 113: {} })).toThrow("109");
});
it("requires the reviewed closing chapter to fall inside the declared optional run", async () => {
  const { readFile } = await import("node:fs/promises");
  const { books } = JSON.parse(
    await readFile(
      new URL(
        "../resources/creative-library/source-scenes.json",
        import.meta.url
      ),
      "utf8"
    )
  );
  const b = books.find((b) => b.traces.some((t) => t.extra === "interval"));
  const { playbooks } =
    await import("../apps/desktop/src/renderer/src/utils/fusionPlaybooks.ts");
  const path = playbooks[b.workId].path;
  const chapters = [];
  for (const t of b.traces) {
    for (const s of t.steps) chapters[s.n] = { text: "🌱" + s.quote };
  }
  const t = b.traces.find((t) => t.extra === "interval");
  const r = traceSteps(b.workId, { chapters }, path, b.runs).find(
    (row) => row.extra === "interval"
  );
  expect(r.steps.at(-1).start).toBe(1);
  expect(t.target).toBeGreaterThan(r.steps.at(-1).n);
  const runs = b.runs.map(([a, z]) => [z === t.target ? z : a, z]);
  expect(() => traceSteps(b.workId, { chapters }, path, runs)).toThrow(
    "Missing target passage"
  );
});

it.each(["1.13.0", "1.14.0", "1.15.0"])(
  "binds %s to unique quotes, the installed edition and an exact set of adaptations",
  async (since) => {
    const { readFile } = await import("node:fs/promises");
    const { books } = JSON.parse(
      await readFile(
        new URL(
          "../resources/creative-library/source-scenes.json",
          import.meta.url
        ),
        "utf8"
      )
    );
    const b = books.find(
      (b) =>
        b.episodes.extra.some((e) => e.since === since) &&
        b.traces.some((t) => t.steps.length >= 3)
    );
    const chapters = [];
    for (const { steps } of [
      b.episodes,
      ...b.episodes.extra,
      ...b.episodes.threads
    ])
      for (const s of steps) chapters[s.n] = { text: "🍵" + s.quote };
    const positions = b.scenes.map((s) => s[7]);
    const read = (traces = b.traces, ns = positions) =>
      episodeData(b.workId, { chapters }, ns, traces);
    expect(read().steps).toEqual(
      b.episodes.steps.map((s) => ({ ...s, start: 1 }))
    );
    const t = b.traces.find((t) => t.steps.length >= 3);
    expect(() => read([])).toThrow("Unmatched");
    expect(() => read([...b.traces, t])).toThrow("Invalid episode");
    expect(() => read([{ ...t, steps: [...t.steps, t.steps[0]] }])).toThrow(
      "Invalid episode"
    );
    expect(read().checks).toEqual(b.episodes.checks);
    const clue = b.episodes.threads.find((t) => t.focus);
    expect(read().threads.find((t) => t.focus).focus).toBe(clue.focus);
    const bond = b.episodes.threads.find((t) => t.people);
    expect(read().threads.find((t) => t.people)).toMatchObject({
      people: bond.people,
      thread: bond.thread
    });
    for (const s of bond.steps) {
      for (const name of bond.people) {
        expect(s.quote).toContain(name);
        chapters[s.n].text = name + "……" + s.quote.replaceAll(name, "某人");
        expect(() => read()).toThrow("Unverified step");
        chapters[s.n].text = "🍵" + s.quote;
      }
    }
    // Another mention elsewhere in the chapter cannot rescue a missing quote.
    const passage = clue.steps[1];
    chapters[passage.n].text =
      clue.focus + "…" + passage.quote.replaceAll(clue.focus, "别处");
    expect(() => read()).toThrow("Unverified step");
    chapters[passage.n].text = "🍵" + passage.quote;
    const fresh = b.episodes.extra.find((e) => e.since === since);
    expect(read().extra).toContainEqual({
      ...fresh,
      steps: fresh.steps.map((s) => ({ ...s, start: 1 }))
    });
    const other = fresh.steps[0];
    chapters[other.n].text += other.quote;
    expect(() => read()).toThrow("Unverified step");
    chapters[other.n].text = "🍵" + other.quote;
    expect(() => read([...b.traces, { steps: [other] }])).toThrow(
      "Repeated episode"
    );
    const n = b.episodes.steps[0].n;
    expect(() =>
      read(
        b.traces,
        positions.filter((i) => i !== n)
      )
    ).toThrow("Invalid episode");
    chapters[n].text += chapters[n].text;
    expect(() => read()).toThrow("Unverified step");
    delete chapters[n];
    expect(() => read()).toThrow("Unverified step");
    expect(() => episodeData("missing", { chapters }, positions, [])).toThrow(
      "Missing episode"
    );
  }
);
