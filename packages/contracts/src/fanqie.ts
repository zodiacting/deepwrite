import { z } from "zod";
import { EnvelopeBaseSchema } from "./envelope";

/**
 * 番茄资料下载（本地研究用）。
 *
 * 网页端只公开目录与部分章节；更多章节需要使用者自己的番茄登录会话。
 * 这里的所有能力都按“个人离线研究”限定：单本、限速、不提供批量队列。
 */

export const FANQIE_MAX_SEARCH_QUERY_CHARS = 200;
export const FANQIE_MAX_SEARCH_CANDIDATES = 6;
export const FANQIE_MAX_CHAPTERS_PER_TASK = 3_000;
export const FANQIE_CHAPTER_INTERVAL_MS = 1_200;

const TrimmedQuerySchema = z
  .string()
  .trim()
  .min(1, "请输入书名。")
  .refine(
    (value) => [...value].length <= FANQIE_MAX_SEARCH_QUERY_CHARS,
    "书名或链接不能超过 200 个字符。"
  );

const BookIdSchema = z
  .string()
  .trim()
  .regex(/^\d{10,24}$/u, "书籍 ID 格式不正确。");

const CoverUrlSchema = z.string().max(2_048).nullable();

export const FanqieSearchCandidateSchema = z.strictObject({
  bookId: BookIdSchema,
  title: z.string().min(1).max(200),
  author: z.string().max(120),
  coverUrl: CoverUrlSchema,
  chapterCount: z.number().int().min(0).max(20_000),
  abstract: z.string().max(2_000)
});
export type FanqieSearchCandidate = z.infer<typeof FanqieSearchCandidateSchema>;

export const FanqieChapterSchema = z.strictObject({
  itemId: z.string().regex(/^\d{10,24}$/u),
  title: z.string().min(1).max(200),
  order: z.number().int().min(0).max(20_000),
  locked: z.boolean()
});
export type FanqieChapter = z.infer<typeof FanqieChapterSchema>;

export const FanqieVolumeSchema = z.strictObject({
  name: z.string().max(200),
  chapters: z.array(FanqieChapterSchema).max(5_000)
});
export type FanqieVolume = z.infer<typeof FanqieVolumeSchema>;

export const FanqieBookSchema = z.strictObject({
  bookId: BookIdSchema,
  title: z.string().min(1).max(200),
  author: z.string().max(120),
  abstract: z.string().max(4_000),
  coverUrl: CoverUrlSchema,
  chapterCount: z.number().int().min(0).max(20_000),
  volumes: z.array(FanqieVolumeSchema).max(200)
});
export type FanqieBook = z.infer<typeof FanqieBookSchema>;

export const FANQIE_TASK_STATUSES = [
  "running",
  "completed",
  "failed",
  "cancelled",
  "login-required"
] as const;
export const FanqieTaskStatusSchema = z.enum(FANQIE_TASK_STATUSES);
export type FanqieTaskStatus = z.infer<typeof FanqieTaskStatusSchema>;

export const FanqieTaskSnapshotSchema = z.strictObject({
  taskId: z.string().min(1),
  bookId: BookIdSchema,
  title: z.string().max(200),
  status: FanqieTaskStatusSchema,
  total: z.number().int().min(0),
  completed: z.number().int().min(0),
  failed: z.number().int().min(0),
  currentTitle: z.string().max(200),
  message: z.string().max(500),
  needsLogin: z.boolean(),
  outputDir: z.string().max(4_096),
  startedAt: z.string().datetime(),
  finishedAt: z.string().datetime().nullable()
});
export type FanqieTaskSnapshot = z.infer<typeof FanqieTaskSnapshotSchema>;

export const FanqieLibraryBookSchema = z.strictObject({
  bookId: BookIdSchema,
  title: z.string().max(200),
  author: z.string().max(120),
  chapterCount: z.number().int().min(0),
  downloadedCount: z.number().int().min(0),
  wordCount: z.number().int().min(0),
  outputDir: z.string().max(4_096),
  updatedAt: z.string().datetime()
});
export type FanqieLibraryBook = z.infer<typeof FanqieLibraryBookSchema>;

export const FanqieLoginStateSchema = z.strictObject({
  loggedIn: z.boolean(),
  hint: z.string().max(200)
});
export type FanqieLoginState = z.infer<typeof FanqieLoginStateSchema>;

const StartChapterIdsSchema = z
  .array(z.string().regex(/^\d{10,24}$/u))
  .min(1, "请至少选择一章。")
  .max(FANQIE_MAX_CHAPTERS_PER_TASK);

const SearchPayloadSchema = z.strictObject({ query: TrimmedQuerySchema });
const BookPayloadSchema = z.strictObject({ bookId: BookIdSchema });
const StartPayloadSchema = z.strictObject({
  bookId: BookIdSchema,
  chapterIds: StartChapterIdsSchema
});
const BookTargetPayloadSchema = z.strictObject({ bookId: BookIdSchema });
const OptionalBookTargetPayloadSchema = z.strictObject({
  bookId: BookIdSchema.optional()
});
const EmptyPayloadSchema = z.object({});

export const FanqieSearchCommandEnvelopeSchema = EnvelopeBaseSchema.extend({
  type: z.literal("fanqie.search"),
  payload: SearchPayloadSchema
});
export const FanqieBookCommandEnvelopeSchema = EnvelopeBaseSchema.extend({
  type: z.literal("fanqie.book"),
  payload: BookPayloadSchema
});
export const FanqieStartCommandEnvelopeSchema = EnvelopeBaseSchema.extend({
  type: z.literal("fanqie.start"),
  payload: StartPayloadSchema
});
export const FanqieCancelCommandEnvelopeSchema = EnvelopeBaseSchema.extend({
  type: z.literal("fanqie.cancel"),
  payload: EmptyPayloadSchema
});
export const FanqieTaskCommandEnvelopeSchema = EnvelopeBaseSchema.extend({
  type: z.literal("fanqie.task"),
  payload: EmptyPayloadSchema
});
export const FanqieLibraryCommandEnvelopeSchema = EnvelopeBaseSchema.extend({
  type: z.literal("fanqie.library"),
  payload: EmptyPayloadSchema
});
export const FanqieRemoveBookCommandEnvelopeSchema = EnvelopeBaseSchema.extend({
  type: z.literal("fanqie.removeBook"),
  payload: BookTargetPayloadSchema
});
export const FanqieOpenFolderCommandEnvelopeSchema = EnvelopeBaseSchema.extend({
  type: z.literal("fanqie.openFolder"),
  payload: OptionalBookTargetPayloadSchema
});
export const FanqieLoginCommandEnvelopeSchema = EnvelopeBaseSchema.extend({
  type: z.literal("fanqie.login"),
  payload: EmptyPayloadSchema
});
export const FanqieLoginStateCommandEnvelopeSchema = EnvelopeBaseSchema.extend({
  type: z.literal("fanqie.loginState"),
  payload: EmptyPayloadSchema
});
export const FanqieLogoutCommandEnvelopeSchema = EnvelopeBaseSchema.extend({
  type: z.literal("fanqie.logout"),
  payload: EmptyPayloadSchema
});

export const FanqieCommandSchemas = [
  FanqieSearchCommandEnvelopeSchema,
  FanqieBookCommandEnvelopeSchema,
  FanqieStartCommandEnvelopeSchema,
  FanqieCancelCommandEnvelopeSchema,
  FanqieTaskCommandEnvelopeSchema,
  FanqieLibraryCommandEnvelopeSchema,
  FanqieRemoveBookCommandEnvelopeSchema,
  FanqieOpenFolderCommandEnvelopeSchema,
  FanqieLoginCommandEnvelopeSchema,
  FanqieLoginStateCommandEnvelopeSchema,
  FanqieLogoutCommandEnvelopeSchema
] as const;
export type FanqieCommand = z.infer<(typeof FanqieCommandSchemas)[number]>;

export const FanqieProgressEventEnvelopeSchema = EnvelopeBaseSchema.extend({
  type: z.literal("fanqie.progress"),
  payload: FanqieTaskSnapshotSchema
});
export type FanqieProgressEvent = z.infer<
  typeof FanqieProgressEventEnvelopeSchema
>;

export const FanqieSearchResultSchema = z.strictObject({
  candidates: z.array(FanqieSearchCandidateSchema)
});
export type FanqieSearchResult = z.infer<typeof FanqieSearchResultSchema>;

export const FanqieBookResultSchema = z.strictObject({
  book: FanqieBookSchema
});
export type FanqieBookResult = z.infer<typeof FanqieBookResultSchema>;

export const FanqieTaskResultSchema = z.strictObject({
  task: FanqieTaskSnapshotSchema.nullable()
});
export type FanqieTaskResult = z.infer<typeof FanqieTaskResultSchema>;

export const FanqieLibraryResultSchema = z.strictObject({
  books: z.array(FanqieLibraryBookSchema),
  rootDir: z.string().max(4_096)
});
export type FanqieLibraryResult = z.infer<typeof FanqieLibraryResultSchema>;

export const FanqieSimpleResultSchema = z.strictObject({
  ok: z.boolean(),
  message: z.string().max(500)
});
export type FanqieSimpleResult = z.infer<typeof FanqieSimpleResultSchema>;

export const FanqieResultSchema = z.union([
  FanqieSearchResultSchema,
  FanqieBookResultSchema,
  FanqieTaskResultSchema,
  FanqieLibraryResultSchema,
  FanqieLoginStateSchema,
  FanqieSimpleResultSchema
]);
export type FanqieResult = z.infer<typeof FanqieResultSchema>;

export interface FanqieApi {
  search(query: string): Promise<FanqieSearchResult>;
  book(bookId: string): Promise<FanqieBookResult>;
  start(bookId: string, chapterIds: string[]): Promise<FanqieTaskResult>;
  cancel(): Promise<FanqieTaskResult>;
  task(): Promise<FanqieTaskResult>;
  library(): Promise<FanqieLibraryResult>;
  removeBook(bookId: string): Promise<FanqieSimpleResult>;
  openFolder(bookId?: string): Promise<FanqieSimpleResult>;
  login(): Promise<FanqieLoginState>;
  loginState(): Promise<FanqieLoginState>;
  logout(): Promise<FanqieSimpleResult>;
  onProgress(listener: (event: FanqieProgressEvent) => void): () => void;
}
