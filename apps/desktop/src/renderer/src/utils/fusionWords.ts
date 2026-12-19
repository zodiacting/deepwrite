const common = new Set(
  (
    "我想 想要 一本 故事 小说 主角 被人 每次 他们 希望 可以 需要 不能 一个 这个 就是 既要 又要 还有 一起 以及 然后 通过 只要 都要 如何 让人 " +
    "the and for from that this with about into want story novel where hero should like make each every"
  ).split(" ")
);

// Shared by source search and local volume suggestions. Never query remote services.
let segmenter: Intl.Segmenter | undefined;
export function fusionWords(text: string, limit = Infinity): string[] {
  if (!text.trim() || typeof Intl.Segmenter !== "function") return [];
  segmenter ??= new Intl.Segmenter("zh-CN", { granularity: "word" });
  const words = new Map<string, string>();
  for (const { segment, isWordLike } of segmenter.segment(
    text.normalize("NFC")
  )) {
    const key = segment.toLowerCase();
    if (
      !isWordLike ||
      common.has(key) ||
      !/\p{L}/u.test(key) ||
      key.length > 32 ||
      [...key].length < (/\p{Script=Han}/u.test(key) ? 2 : 3)
    )
      continue;
    if (!words.has(key)) words.set(key, segment);
    if (words.size === limit) break;
  }
  return [...words.values()];
}

const weak = new Set(
  "自己 一个 家里 家里人 回来 一回 个人 一天 有人 第一 第二 时候 明天 那个 一次 起来 不能 怎么 能不能 第一次 一只 两个 一下 一边 地方 什么 今天 下次 这次 这样 那样 一家 一直".split(
    " "
  )
);
export function notFiller(t: string) {
  return !weak.has(t) && !/^第[一二三四五六七八九十]+$/u.test(t);
}
export function meaningful(text: string) {
  return fusionWords(text).filter(notFiller);
}
