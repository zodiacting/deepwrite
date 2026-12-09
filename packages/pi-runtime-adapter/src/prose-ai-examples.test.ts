import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { auditProseAiSignals } from "./prose-ai-signals";

const cloudRoot = "resources/cloud-writing";
const rendererUtils = "apps/desktop/src/renderer/src/utils";

function filesIn(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesIn(path) : [path];
  });
}

const sources = [
  ...["webnovel-long", "webnovel-short", "webnovel-exemplars"].flatMap(
    (suite) =>
      filesIn(join(cloudRoot, suite)).filter((file) =>
        /(?:\/references\/.+\.md|\/(?:SKILL\.md|agent-team\.json))$/u.test(file)
      )
  ),
  ...["Onboarding", "Starter", "Polish"].map((name) =>
    join(rendererUtils, `webnovel${name}Prompts.ts`)
  ),
  ...filesIn(join(rendererUtils, "webnovel-genre-suites")).filter((file) =>
    file.endsWith(".ts")
  ),
  "packages/contracts/src/agent-prompts/webnovel-craft.ts"
];

function positiveExamples(source: string): string[] {
  const examples: string[] = [];
  let exampleColumn = -1;
  for (const line of source.split("\n")) {
    const example = /^\s*(?:>\s*|-\s*)?✅\s+(.+)$/u.exec(line)?.[1];
    if (example) examples.push(example);
    if (!line.startsWith("|")) {
      exampleColumn = -1;
      continue;
    }
    const columns = line
      .split("|")
      .slice(1, -1)
      .map((column) => column.trim());
    const header = columns.findIndex((column) => column.startsWith("✅"));
    if (header >= 0) {
      exampleColumn = header;
      continue;
    }
    const value = columns[exampleColumn];
    if (value && !/^-+$/u.test(value)) examples.push(value);
  }
  return examples;
}

it("keeps positive prose examples out of mandatory edits and removes obsolete instructions", () => {
  const failures: string[] = [];
  let count = 0;
  let executionCount = 0;
  let executionHits = 0;
  for (const file of sources) {
    const raw = readFileSync(file, "utf8");
    const source = file.endsWith("agent-team.json")
      ? raw.replaceAll("\\n", "\n")
      : raw;
    for (const line of source.split("\n")) {
      if (/^\s*(?:[- >]+\s*)?❌/u.test(line)) continue;
      const obsolete =
        /慢镜(?:动作)?拆帧|呼吸拆帧|微表情|微观体感推拉|体温脉搏触点|失态微动作|[56]\s*[–—-]\s*6\s*层微观|暗金冷泽/u.exec(
          line
        );
      if (obsolete) failures.push(`${file}: ${obsolete[0]}`);
    }
    for (const text of positiveExamples(source)) {
      const hits = auditProseAiSignals(text, "A").hits;
      count += 1;
      if (file.includes("/webnovel-exemplars/")) {
        executionCount += 1;
        executionHits += hits.length;
      }
      const edits = hits.filter(({ needsEdit }) => needsEdit);
      if (edits.length)
        failures.push(
          `${file}: ${edits.map(({ standard, label }) => `${standard} ${label}`).join("/")} in ${text}`
        );
    }
  }
  expect(count).toBeGreaterThanOrEqual(32);
  expect(executionCount).toBeGreaterThan(0);
  console.info(
    `✅ examples: ${count}; execution-card ✅: ${executionCount}; execution-card hits: ${executionHits}`
  );
  expect(failures).toEqual([]);
});
