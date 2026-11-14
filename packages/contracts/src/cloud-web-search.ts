import { z } from "zod";
import {
  isDeepSeekWebSearchCompatible,
  type ModelApi
} from "./model-configuration";

export const CLOUD_WEB_SEARCH_QUERY_MAX_CHARS = 128;
export const CLOUD_WEB_SEARCH_MAX_RESULTS = 10;
export const CLOUD_WEB_SEARCH_DEFAULT_RESULTS = 5;
export const CLOUD_WEB_SEARCH_PER_RUN_LIMIT = 20;

/** Search uses the existing account gateway, independently of the model API. */
export function isMaomaoWebSearchCompatible(
  model: { provider: string } | null | undefined
): boolean {
  return model?.provider.trim().toLowerCase() === "maomao";
}

export function isCloudWebSearchAvailable(
  model: { provider: string; api?: ModelApi } | null | undefined
): boolean {
  if (isMaomaoWebSearchCompatible(model)) return true;
  if (!model?.api) return false;
  return isDeepSeekWebSearchCompatible({
    provider: model.provider,
    api: model.api
  });
}

const SearchQuerySchema = z
  .string()
  .trim()
  .min(1)
  .refine(
    (value) => [...value].length <= CLOUD_WEB_SEARCH_QUERY_MAX_CHARS,
    "搜索词不能超过 128 个字符。"
  );

export const CloudWebSearchRequestSchema = z.strictObject({
  query: SearchQuerySchema,
  count: z
    .number()
    .int()
    .min(1)
    .max(CLOUD_WEB_SEARCH_MAX_RESULTS)
    .default(CLOUD_WEB_SEARCH_DEFAULT_RESULTS)
});
export type CloudWebSearchRequest = z.infer<typeof CloudWebSearchRequestSchema>;

const SearchUrlSchema = z
  .string()
  .max(8_192)
  .refine((value) => {
    try {
      const url = new URL(value);
      return (
        ["http:", "https:"].includes(url.protocol) &&
        Boolean(url.hostname) &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  });

function maxCodePoints(maximum: number) {
  return (value: string): boolean => Array.from(value).length <= maximum;
}

export const CloudWebSearchHitSchema = z.object({
  title: z.string().trim().min(1).refine(maxCodePoints(500)),
  url: SearchUrlSchema,
  snippet: z.string().refine(maxCodePoints(4_000)),
  summary: z.string().refine(maxCodePoints(8_000)).optional(),
  site: z.string().refine(maxCodePoints(300)).optional(),
  date: z.string().refine(maxCodePoints(100)).optional()
});
export type CloudWebSearchHit = z.infer<typeof CloudWebSearchHitSchema>;

export const CloudWebSearchResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    query: SearchQuerySchema,
    results: z.array(CloudWebSearchHitSchema).max(CLOUD_WEB_SEARCH_MAX_RESULTS)
  })
});
