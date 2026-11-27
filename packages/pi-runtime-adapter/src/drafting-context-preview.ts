import type { AgentRunInput } from "./runtime-types";

export async function optional<T>(
  read: () => Promise<T>
): Promise<T | undefined> {
  try {
    return await read();
  } catch {
    return undefined;
  }
}

export function render(
  input: AgentRunInput,
  parts: Array<string | undefined>,
  cap: number
): string {
  const snippets = parts.filter((part): part is string =>
    Boolean(part?.trim())
  );
  if (!snippets.length) return "";
  const heading =
    input.promptLocale === "en-US"
      ? "[Drafting references automatically preloaded for this turn (read-only preview; fully read existing non-empty files with read before editing)]"
      : "【本轮自动预载的写作现场参考（只读预览；修改已有非空文件前仍须调用 read 完整读取）】";
  const excess = [heading, ...snippets].join("\n\n").length - cap;
  if (excess > 0) {
    // Trim the longest preview (normally the card) so both body tails survive.
    const longest = snippets.reduce(
      (best, part, index) =>
        part.length > snippets[best]!.length ? index : best,
      0
    );
    snippets[longest] = snippets[longest]!.slice(
      0,
      Math.max(0, snippets[longest]!.length - excess)
    );
  }
  return [heading, ...snippets].join("\n\n").slice(0, cap);
}
