/** Shared code-point budget for short, script and long book AGENTS.md. */
export const WRITING_CONTEXT_MAX_CHARACTERS = 10_000;

export function writingContextCharacterCount(content: string): number {
  return Array.from(content).length;
}
