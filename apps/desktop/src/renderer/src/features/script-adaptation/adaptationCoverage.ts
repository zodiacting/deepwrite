/** Outline annotations describe the author's plan, not proof that a chapter was read. */
export function adaptationCoverage(
  outline: string,
  total: number,
  version: string
) {
  const versions: string[] = [];
  const changes = new Int32Array(total + 2);
  let invalid = 0;
  for (const raw of outline.split(/\r?\n/u)) {
    const line = raw.trim().replace(/^[-*]\s+/u, "");
    if (line.startsWith("【原著目录版本】"))
      versions.push(line.slice("【原著目录版本】".length).trim());
    if (!line.startsWith("【原著章序")) continue;
    const marker = line.match(/^【原著章序(\d+)(?:-(\d+))?】\s*→\s*(.+)$/u);
    const from = Number(marker?.[1]);
    const to = Number(marker?.[2] ?? from);
    if (
      !marker ||
      from < 1 ||
      to < from ||
      to > total ||
      /^(?:待定|待核|未定|未知|未安排|待确认)/u.test(marker[3]!)
    ) {
      invalid++;
      continue;
    }
    changes[from] = changes[from]! + 1;
    changes[to + 1] = changes[to + 1]! - 1;
  }
  if (!versions.length) return { status: "unmarked" as const };
  if (versions.length !== 1 || versions[0] !== version)
    return { status: "stale" as const };
  let mapped = 0,
    overlaps = 0,
    depth = 0,
    start = 0;
  const gaps: string[] = [];
  for (let i = 1; i <= total; i++) {
    depth += changes[i]!;
    if (depth > 0) mapped++;
    if (depth > 1) overlaps++;
    if (!depth && !start) start = i;
    if (start && (depth || i === total)) {
      const end = depth ? i - 1 : i;
      gaps.push(start === end ? String(start) : `${start}-${end}`);
      start = 0;
    }
  }
  return { status: "current" as const, total, mapped, overlaps, gaps, invalid };
}
