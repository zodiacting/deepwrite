export function isGenreMethod(item: {
  id: string;
  title: string;
  description?: string | undefined;
}): boolean {
  return /(?:[/:])genre-[\w-]+\.md\b/iu.test(
    `${item.id} ${item.title} ${item.description ?? ""}`
  );
}

/** Older cards without a reviewed prose section remain planning-only. */
export function genreProseMethod(content: string): string | undefined {
  const body =
    /<!-- maomao:prose-method:start -->[\s\S]*?<!-- maomao:prose-method:end -->/u.exec(
      content
    )?.[0];
  if (!body) return undefined;
  const tags = /<!-- maomao:suite-keywords:[^\n]+-->/u.exec(content)?.[0];
  return [tags, body].filter(Boolean).join("\n");
}
