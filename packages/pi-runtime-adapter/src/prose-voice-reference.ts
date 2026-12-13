/** Only expression snippets cross into drafting; source indexes and analysis stay out. */
export function isProseVoiceReference(item: {
  id: string;
  title: string;
  description?: string | undefined;
}): boolean {
  return /anti-ai-contrastive-examples(?:-short)?\.md/iu.test(
    `${item.id} ${item.title} ${item.description ?? ""}`
  );
}

export function proseVoiceReference(
  content: string,
  english = false,
  query = ""
): string {
  if (content.startsWith("<!-- maomao:voice-reference:scoped -->"))
    return content;
  if (!/<!-- human-excerpt:/u.test(content)) return content;
  const snippets = [
    ...content.matchAll(
      /<!-- human-excerpt:\d+:start -->([\s\S]*?)<!-- human-excerpt:\d+:end -->/gu
    )
  ]
    .filter((match) => {
      const before = content.slice(0, match.index);
      const tags =
        [...before.matchAll(/<!-- voice-tags: ([^\n]+) -->/gu)]
          .at(-1)?.[1]
          ?.split("|") ?? [];
      return tags.some(
        (tag) =>
          tag.trim() && query.toLowerCase().includes(tag.trim().toLowerCase())
      );
    })
    .map((match) => match[1]!.trim().replace(/^> ?/gmu, ""))
    .filter(Boolean)
    .slice(0, 3);
  if (!snippets.length) return "";
  return [
    "<!-- maomao:voice-reference:scoped -->",
    english
      ? "[Expression-only excerpts] These unrelated short passages demonstrate sentence flow and dialogue transitions, never story facts or model scenes. Do not reuse names, identities, objects, actions, lines, relationships, rewards or event sequences. Draft solely from this book's confirmed facts. The author's selected voice takes priority; do not imitate the source work's distinctive style."
      : "【仅供语流参考的短片段】以下是不相关作品的短摘录，只观察句子衔接、叙述接对白的方式，不是本书事实或可套用场景。禁止带入其中的人名、身份、道具、动作、原句、人物关系、收益或事件顺序。正文只依据本书已确认事实；作者选定文风优先，不模仿来源作品的独特风格。",
    ...snippets.map(
      (snippet, index) =>
        `${english ? "Excerpt" : "片段"} ${index + 1}\n${snippet}`
    )
  ].join("\n\n");
}
