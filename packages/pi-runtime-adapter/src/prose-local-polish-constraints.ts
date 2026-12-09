/** Audited surface substitutions; all text outside these phrases is immutable.
 * Unsupported semantic rewrites fail closed and remain for author review.
 */
export const SAFE_PROSE_REWRITES: ReadonlyArray<readonly [string, string]> = [
  ["眼神微眯", "眯起眼睛"],
  ["垂下眼睑", "垂下眼睛"],
  ["呼吸微顿", "呼吸停了一下"],
  ["心头微凛", "心里一紧"],
  ["纤毫毕现", "看得清清楚楚"],
  ["赫然撞入眼底", "映入眼中"],
  ["压下心头烦躁", "忍住烦躁"],
  ["压下烦躁", "忍住烦躁"],
  ["拧紧心神", "集中精神"],
  ["唯一桎梏", "唯一的束缚"],
  ["冰冷的机械音", "机械声"],
  ["冰冷的电子音", "电子声"],
  ["不禁", ""],
  ["然而", "不过"],
  ["不仅如此", "还有"],
  ["总而言之", "总之"],
  ["综上所述", "总之"]
];

/** Exact reconstruction also protects arbitrary names, objects and actions. */
export function isSafeProseSurfaceRewrite(
  before: string,
  after: string
): boolean {
  const pending: Array<readonly [number, number]> = [[0, 0]];
  const visited = new Set<string>();
  for (let index = 0; index < pending.length; index++) {
    const [left, right] = pending[index]!;
    if (left === before.length && right === after.length) return true;
    const key = `${left}:${right}`;
    if (visited.has(key)) continue;
    visited.add(key);
    if (left < before.length && before[left] === after[right])
      pending.push([left + 1, right + 1]);
    for (const [source, replacement] of SAFE_PROSE_REWRITES) {
      if (
        before.startsWith(source, left) &&
        after.startsWith(replacement, right)
      )
        pending.push([left + source.length, right + replacement.length]);
    }
  }
  return false;
}
