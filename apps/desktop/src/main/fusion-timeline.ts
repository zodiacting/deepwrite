import { createHash, randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import {
  lstat,
  mkdir,
  readFile,
  rename,
  unlink,
  writeFile
} from "node:fs/promises";
import { dirname, isAbsolute, join, normalize } from "node:path";
import type { LongBookAnalysisSource } from "@maomaoxiezuo/contracts";
import { withConfigurationLock } from "./configuration-lock";

export type Encoder = (chapters: string[]) => Promise<unknown>;
/** The executable is configured by the isolated maintenance launcher, never by IPC. */
export function offlineEncoder(executable: string): Encoder {
  if (!isAbsolute(executable)) throw new Error("Invalid encoder");
  return (chapters) =>
    new Promise((resolve, reject) => {
      const child = execFile(
        executable,
        [],
        { timeout: 1800000, maxBuffer: 32 * 1024 * 1024 },
        (error, stdout) => {
          if (!error) {
            try {
              resolve(JSON.parse(stdout));
              return;
            } catch {
              /* fail closed */
            }
          }
          reject(new Error("Offline encoder failed"));
        }
      );
      child.stdin!.on("error", () => reject(new Error("Encoder stopped")));
      child.stdin!.end(JSON.stringify(chapters) + "\n");
    });
}
export function bodyOf(source: LongBookAnalysisSource) {
  return source.chapters.map((c, i) =>
    !i &&
    c.title === "正文前内容" &&
    source.diagnostics.some((d) => d.code === "preface_detected")
      ? ""
      : c.text.replace(/\s+/gu, "")
  );
}
// Coordinates are measured in Unicode code points. A missing chapter, overlap,
// invalid score, forward reference or truncated final window invalidates the edition.
export function timeline(chapters: string[], data: unknown) {
  if (!Array.isArray(data) || !data.length) throw new Error("No windows");
  const spans: number[][] = [];
  let characters = 0,
    links = 0;
  const starts: number[] = [];
  const scenes: string[] = [];
  for (const [chapter, text] of chapters.entries()) {
    const points = [...text],
      length = points.length,
      count = Math.ceil(length / 288);
    starts.push(characters);
    characters += length;
    for (let j = 0; j < count; j++) {
      const row: unknown = data[spans.length];
      if (
        !Array.isArray(row) ||
        row.length !== 17 ||
        !row.every(Number.isSafeInteger) ||
        row[0] !== chapter ||
        row[1] !== Math.floor((length * j) / count) ||
        row[2] !== Math.floor((length * (j + 1)) / count) ||
        row.slice(4).some((x) => Math.abs(x) > 10001) ||
        (row[3] === -1
          ? starts[chapter] !== 0 || row[4] !== 0
          : (spans[row[3]]?.[0] ?? chapter) >= chapter)
      )
        throw new Error("Invalid window");
      if (row[3] !== -1) links++;
      scenes.push(points.slice(row[1], row[2]).join(""));
      spans.push(row);
    }
  }
  if (spans.length !== data.length) throw new Error("Trailing windows");
  const evidence = createHash("sha256")
    .update(JSON.stringify(spans))
    .digest("hex");
  const position = (r: number[]) =>
    (starts[r[0]!]! + (r[1]! + r[2]!) / 2) / characters;
  function rank(start: number, end: number, roles: number[]) {
    let best = -Infinity,
      selected: number[] | undefined,
      role = 0;
    for (const [i, row] of spans.entries()) {
      if (
        position(row) < start ||
        position(row) >= end ||
        row[2]! - row[1]! < 32
      )
        continue;
      const text = scenes[i]!;
      if (
        /作者有话|求月票|求收藏|读者群|推荐票|https?:|[-=_]{6,}|[�]/u.test(text)
      )
        continue;
      const cues = [
        /答应|选择|决定|只好|拒绝|机会|打算|愿意|不得不|宁可|宁愿/u,
        /代价|否则|为了|威胁|如果|只有|不然|条件|牺牲/u,
        /竟然|没想到|误会|当年|被迫|当初|原来|从此|终于|后悔/u,
        /隐瞒|真相|证据|利用|合作|背叛|出卖|收买|反击|放弃/u
      ].filter((r) => r.test(text)).length;
      const scores = row.slice(5),
        mean = scores.reduce((a, b) => a + b) / scores.length;
      for (const id of roles) {
        const score = scores[id]! - mean * 0.68 + row[4]! * 0.04 + 150 * cues;
        if (score > best) {
          best = score;
          selected = row;
          role = id;
        }
      }
    }
    return selected && { row: selected, role };
  }
  function scene(row: number[]) {
    const chapter = row[0]!,
      from = row[1]!,
      to = row[2]!;
    const points = [...chapters[chapter]!];
    return { chapter, from, to, text: points.slice(from, to).join("") };
  }
  const middle = rank(0.32, 0.65, [1, 2, 3, 4, 6, 11]),
    late = rank(0.7, 0.99, [5, 7, 8, 9, 10]);
  const tail = scene(spans.at(-1)!);
  const stages =
    middle &&
    late &&
    middle.row[0]! > spans[0]![0]! &&
    late.row[0]! > middle.row[0]!
      ? {
          middle: scene(middle.row),
          late: scene(late.row),
          prior: scene(spans[late.row[3]!]!),
          tail,
          roles: [middle.role, late.role]
        }
      : undefined;
  // Compare each sixth with this edition's own baseline. Center each passage
  // against the other probes so generic prose doesn't win every phase.
  const sum = Array<number>(12).fill(0),
    weights = Array<number>(6).fill(0);
  const bands = weights.map(() => sum.slice());
  for (const row of spans) {
    const scores = row.slice(5),
      mean = scores.reduce((a, b) => a + b) / scores.length;
    const phase = Math.floor(position(row) * 6),
      weight = row[2]! - row[1]!;
    weights[phase] = weights[phase]! + weight;
    scores.forEach((score, id) => {
      const value = weight * (score - mean);
      sum[id] = sum[id]! + value;
      bands[phase]![id] = bands[phase]![id]! + value;
    });
  }
  const rhythm: number[] = [];
  for (const [phase, band] of bands.entries()) {
    if (!weights[phase]) break;
    const lift = band.map(
      (value, id) => value / weights[phase]! - sum[id]! / characters
    );
    const ranked = lift.map((_, id) => id).sort((a, b) => lift[b]! - lift[a]!);
    const choice = ranked.find((id) => id !== rhythm.at(-1) && lift[id]! > 0);
    if (choice === undefined && lift[ranked[0]!]! <= 0) break;
    rhythm.push(choice ?? ranked[0]!);
  }
  return { characters, windows: spans.length, links, evidence, stages, rhythm };
}
export type Timeline = ReturnType<typeof timeline>;
export async function indexEdition(
  queue: string,
  digest: string,
  source: LongBookAnalysisSource,
  encode?: Encoder,
  onValidated?: (spans: number[][]) => void
) {
  if (
    !isAbsolute(queue) ||
    normalize(queue) !== queue ||
    !queue.endsWith(".queue.json") ||
    !/^[0-9a-f]{64}$/u.test(digest)
  )
    throw new Error("Invalid index");
  const dir = queue.replace(/\.queue\.json$/u, ".index-v1"),
    path = join(dir, `${digest}.json`);
  if (encode) await mkdir(dir, { mode: 0o700, recursive: true });
  if (!(await lstat(dir)).isDirectory() || dirname(path) !== dir)
    throw new Error("Invalid index");
  const chapters = bodyOf(source);
  const model = "bge-zh-v1";
  try {
    const info = await lstat(path);
    if (!info.isFile() || info.size > 32 * 1024 * 1024)
      throw new Error("Invalid file");
    const cached = JSON.parse(await readFile(path, "utf8"));
    if (cached.digest !== digest || cached.model !== model)
      throw new Error("Wrong edition");
    const result = timeline(chapters, cached.spans);
    onValidated?.(cached.spans);
    return result;
  } catch (e) {
    if (!encode) throw e;
  }
  const spans = await encode(chapters),
    result = timeline(chapters, spans);
  await withConfigurationLock(path, async () => {
    const temp = path + "." + randomUUID() + ".tmp";
    try {
      await writeFile(temp, JSON.stringify({ digest, model, spans }), {
        mode: 0o600,
        flag: "wx",
        flush: true
      });
      await rename(temp, path);
    } finally {
      await unlink(temp).catch(() => {});
    }
  });
  onValidated?.(spans as number[][]);
  return result;
}
