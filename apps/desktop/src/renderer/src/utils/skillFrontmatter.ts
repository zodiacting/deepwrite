import {
  parseSkillMarkdown,
  type SkillMarkdownErrorCode,
  type SkillMarkdownParseResult
} from "@maomaoxiezuo/contracts";

export type SkillFrontmatterErrorCode = SkillMarkdownErrorCode;
export type SkillFrontmatterParseResult = SkillMarkdownParseResult;

export const parseSkillFrontmatter = parseSkillMarkdown;
