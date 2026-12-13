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
  "灵异志怪",
  "无限流",
  "青春校园",
  "体育竞技",
  "职业行业",
  "娱乐文娱",
  "轻小说",
  "都市异能",
  "家庭婚恋",
  "日常治愈",
  "冒险探索",
  "神话传说",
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
