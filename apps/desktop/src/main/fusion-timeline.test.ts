import { it, expect } from "vitest";
import { timeline } from "./fusion-timeline";
it("requires every character including Unicode and the last slice, and validates previous links", () => {
  const chapters = ["", "🌊".repeat(600), "船".repeat(200), "岸".repeat(200)];
  const rows = Array.from({ length: 5 }, (_, i) => [
    Math.max(1, i - 1),
    i < 3 ? i * 200 : 0,
    i < 3 ? (i + 1) * 200 : 200,
    i < 3 ? -1 : i - 1,
    i < 3 ? 0 : 6000,
    ...Array(12).fill(5500)
  ]);
  expect(timeline(chapters, rows)).toMatchObject({
    characters: 1000,
    windows: 5,
    links: 2
  });
  expect(() => timeline(chapters, rows.slice(0, -1))).toThrow();
  for (const [index, col, value] of [
    [1, 1, 201],
    [4, 3, 4],
    [0, 4, 33],
    [4, 5, 10002],
    [3, 3, -1],
    [2, 2, 599],
    [2, 5, NaN]
  ] as const) {
    const copy = structuredClone(rows);
    copy[index]![col] = value;
    expect(() => timeline(chapters, copy)).toThrow();
  }
});
