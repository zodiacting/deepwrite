/** Workflow shortcuts always preserve an unsent draft, and never send it. */
export function appendAdaptationPrompt(draft: string, prompt: string): string {
  if (!draft.trim()) return prompt;
  if (draft === prompt || draft.endsWith(`\n\n${prompt}`)) return draft;
  return `${draft}\n\n${prompt}`;
}
