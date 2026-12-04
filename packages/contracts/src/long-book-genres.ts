import { z } from "zod";

export const LONG_BOOK_GENRES = [
  "玄幻",
  "仙侠",
  "都市",
  "科幻",
  "末世",
  "悬疑",
  "历史",
  "奇幻",
  "游戏",
  "言情",
  "古言",
  "年代",
  "武侠",
  "军事",
  "现实",
  "种田",
  "快穿",
  "其他"
] as const;

/**
 * The enum is primarily a UI suggestion list. Imported projects may preserve
 * a custom genre, so the wire contract deliberately accepts any short label.
 */
export const LongBookGenreSchema = z.string().trim().min(1).max(120);
export type LongBookGenre = z.infer<typeof LongBookGenreSchema>;
