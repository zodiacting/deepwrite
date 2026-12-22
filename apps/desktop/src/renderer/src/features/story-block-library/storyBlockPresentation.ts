import type { StoryBlockScopeKind } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";

export const t = createScopedTranslator("extras.storyBlockLibrary");
export function scopeLabel(scope: StoryBlockScopeKind) {
  if (scope === "excerpt") return t("excerpt");
  if (scope === "single_chapter_segment") return t("eventSegment");
  return t("fullChapter");
}

export function readList(value: string) {
  return [
    ...new Set(
      value
        .split(/[,，、\n]+/u)
        .map((item) => item.trim())
        .filter(Boolean)
    )
  ];
}

export function paragraphs(text: string) {
  let offset = 0;
  return (text.match(/[^\r\n]+(?:[\r\n]+|$)|[\r\n]+/gu) ?? []).map((part) => {
    const start = offset;
    offset += Array.from(part).length;
    return { start, end: offset, text: part };
  });
}
