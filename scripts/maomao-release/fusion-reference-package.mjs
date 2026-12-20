import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { gzipSync } from "node:zlib";

export const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const slug = (prefix, value) => `${prefix}-${sha256(value).slice(0, 32)}`;
const utf8 = (value) => Buffer.from(value, "utf8");
const quotePattern = (value) => value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

function startMatches(text, quote, expected) {
  const found = text.indexOf(quote);
  if (found < 0 || text.indexOf(quote, found + 1) !== -1) return null;
  const startCodePoint = Array.from(text.slice(0, found)).length;
  if (startCodePoint !== expected) return null;
  return { startCodePoint, endCodePoint: startCodePoint + Array.from(quote).length };
}

function shelfWorkId(editionId) {
  return `src-${sha256(`shelf:${editionId}`).slice(0, 20)}`;
}

function sceneCards(book, scenes) {
  const match = scenes.books.find(
    (item) =>
      item.workId === shelfWorkId(book.editionId) &&
      item.title.trim().normalize("NFC") === book.title.trim().normalize("NFC")
  );
  if (!match) return { legacyWorkIds: [], cards: [], unmatchedCards: 0, totalCards: 0 };
  const cards = [];
  const chaptersByOrder = new Map(book.chapters.map((chapter) => [chapter.order, chapter]));
  // The shared reader may insert an unnumbered preface as chapter 1, while
  // source-scenes numbers printed chapters. Direct order wins; only bridge
  // that explicit preface case when quote and offset prove the next chapter.
  const hasSyntheticPreface = book.chapters[0]?.title === "正文前内容";
  const cardKeys = new Set();
  let unmatchedCards = 0;
  let totalCards = 0;
  function resolveChapter(step) {
    if (!Number.isInteger(step.n)) return undefined;
    const direct = chaptersByOrder.get(step.n);
    if (direct && startMatches(direct.text, step.quote, step.start)) return direct;
    if (!hasSyntheticPreface) return direct;
    const afterPreface = chaptersByOrder.get(step.n + 1);
    return afterPreface && startMatches(afterPreface.text, step.quote, step.start)
      ? afterPreface
      : direct;
  }
  function card(label, summary, kind, steps) {
    totalCards += 1;
    const ranges = [];
    let valid = Array.isArray(steps) && steps.length > 0;
    for (const step of steps ?? []) {
      const chapter = resolveChapter(step);
      const range = chapter && startMatches(chapter.text, step.quote, step.start);
      if (!range || !chapter.chapterId) {
        valid = false;
        break;
      }
      ranges.push({
        chapterId: chapter.chapterId,
        ...range,
        sha256: sha256(utf8(step.quote))
      });
    }
    if (!valid) {
      unmatchedCards += 1;
      return;
    }
    const key = JSON.stringify([label, ranges]);
    if (cardKeys.has(key)) return;
    cardKeys.add(key);
    const first = resolveChapter(steps[0]);
    const last = resolveChapter(steps.at(-1));
    cards.push({
      blockId: slug("card", `${match.workId}:${label}:${JSON.stringify(ranges)}`),
      blockRevision: 1,
      title: label,
      summary,
      kind,
      chapterLabel:
        first.order === last.order
          ? first.title
          : `${first.title}–${last.title}`,
      ranges,
      charCount: ranges.reduce(
        (total, range) => total + range.endCodePoint - range.startCodePoint,
        0
      )
    });
  }
  for (const trace of match.traces ?? [])
    card(trace.label, trace.move, "reviewed-arc", trace.steps);
  for (const episode of [match.episodes, ...(match.episodes?.extra ?? []), ...(match.episodes?.threads ?? [])].filter(Boolean)) {
    const summary = episode.steps.map((step) => step.event).filter(Boolean).join("\n");
    card(episode.label, summary, "reviewed-episode", episode.steps);
  }
  for (const scene of match.scenes ?? []) {
    const [id, chapterTitle, start, quote, eventId, appealId, focusId, n, , kind] = scene;
    const summary = [match.words[eventId], match.words[appealId], match.words[focusId]]
      .filter(Boolean)
      .join("\n");
    card(kind || chapterTitle || `场景 ${id}`, summary, "reviewed-scene", [{n, quote, start}]);
  }
  if (totalCards >= 20 && unmatchedCards / totalCards > 0.1)
    throw new Error(
      `《${book.title}》剧情卡未匹配率 ${((unmatchedCards / totalCards) * 100).toFixed(1)}%（${unmatchedCards}/${totalCards}）超过 10%，阻断发布。`
    );
  return { legacyWorkIds: [match.workId], cards, unmatchedCards, totalCards };
}

function headerValue(text, pattern, fallback) {
  return text.match(pattern)?.[1]?.trim() || fallback;
}

export { sceneCards };

export async function buildBookObject(book, prefix, stagingDir, scenes) {
  if (book.chapters.length === 0) throw new Error("单本参考书没有章节。");
  if (book.chapters.length > 20_000) throw new Error("单本参考书章节过多。");
  const normalized = book.chapters.map((chapter) => ({
    ...chapter,
    text: chapter.text.replace(/\r\n?/gu, "\n")
  }));
  const editionId = book.editionId;
  const catalogBookId = slug(
    "book",
    `${book.title.normalize("NFC").trim()}\n${book.author.normalize("NFC").trim()}`
  );
  const chapters = [];
  const objectRows = [];
  for (const chapter of normalized) {
    const text = utf8(chapter.text);
    if (text.byteLength > 16 * 1024 * 1024) throw new Error("单章解压后超过 16 MiB。");
    const compressed = gzipSync(text, { level: 9, mtime: 0 });
    if (compressed.byteLength > 4 * 1024 * 1024) throw new Error("单章正文压缩后超过 4 MiB。");
    const textSha256 = sha256(text);
    const chapterId = slug("ch", `${editionId}:${chapter.order}:${chapter.title}`);
    const blobKey = `${prefix}/blobs/ch/${textSha256}.txt.gz`;
    const localPath = join(stagingDir, `${textSha256}.txt.gz`);
    await writeFile(localPath, compressed, { mode: 0o600 });
    chapters.push({
      chapterId,
      order: chapter.order,
      ...(chapter.volume ? { volume: chapter.volume } : {}),
      title: chapter.title,
      charCount: chapter.charCount,
      codePointLength: Array.from(chapter.text).length,
      blobKey,
      blobSha256: sha256(compressed),
      textSha256,
      blobBytes: compressed.byteLength
    });
    objectRows.push({ key: blobKey, path: localPath, sha256: sha256(compressed), bytes: compressed.byteLength });
  }
  const sceneBook = {
    editionId,
    title: book.title,
    author: book.author,
    chapters: normalized.map((chapter, index) => ({
      ...chapter,
      chapterId: chapters[index].chapterId
    }))
  };
  const matched = sceneCards(sceneBook, scenes);
  const index = {
    schemaVersion: 1,
    catalogBookId,
    editionId,
    title: book.title,
    author: book.author,
    genre: book.genre,
    chapters,
    cards: matched.cards
  };
  const indexPlain = utf8(JSON.stringify(index));
  if (indexPlain.byteLength > 16 * 1024 * 1024) throw new Error("单书索引解压后超过 16 MiB。");
  const indexBytes = gzipSync(indexPlain, { level: 9, mtime: 0 });
  if (indexBytes.byteLength > 8 * 1024 * 1024) throw new Error("单书索引压缩后超过 8 MiB。");
  const indexSha256 = sha256(indexBytes);
  const indexKey = `${prefix}/books/${catalogBookId}/${editionId}/index-${indexSha256}.json.gz`;
  const indexPath = join(stagingDir, `${catalogBookId}-${editionId}.index.json.gz`);
  await writeFile(indexPath, indexBytes, { mode: 0o600 });
  objectRows.push({ key: indexKey, path: indexPath, sha256: sha256(indexBytes), bytes: indexBytes.byteLength });
  return {
    catalogBookId,
    legacyWorkIds: matched.legacyWorkIds,
    editionId,
    title: book.title,
    author: book.author,
    genre: book.genre,
    chapterCount: chapters.length,
    totalChars: chapters.reduce((total, chapter) => total + chapter.charCount, 0),
    cardCount: matched.cards.length,
    indexKey,
    indexSha256,
    indexBytes: indexBytes.byteLength,
    objectRows,
    unmatchedCards: matched.unmatchedCards,
    totalCards: matched.totalCards
  };
}

export async function listBookFiles(directory, queuePath) {
  const names = (await readdir(directory, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && !entry.name.startsWith(".") && extname(entry.name).toLowerCase() === ".txt")
    .map((entry) => entry.name)
    .sort((left, right) => left.localeCompare(right, "zh-CN", { numeric: true }));
  if (!names.length) throw new Error("指定目录没有 TXT 书稿。");
  if (!queuePath) return names;
  const queue = JSON.parse(await readFile(queuePath, "utf8"));
  if (!Array.isArray(queue.books)) throw new Error("queue.json 的 books 列表无效。");
  const selected = queue.books.map((book) => book.name);
  if (selected.some((name) => typeof name !== "string" || basename(name) !== name || !names.includes(name)))
    throw new Error("queue.json 引用了目录外或不存在的书稿。");
  return selected;
}

export async function stagePackage({ directory, names, prefix, stagingDir, scenes, readSource, getEditionId }) {
  if (names.length === 0) throw new Error("书目不能为空。");
  if (names.length > 10_000) throw new Error("单次发布书目不能超过 10,000 本。");
  await mkdir(stagingDir, { recursive: true, mode: 0o700 });
  const books = [];
  const objects = new Map();
  let unmatchedCards = 0;
  let totalSceneCards = 0;
  for (const name of names) {
    const source = await readSource(join(directory, name));
    if (!source.chapters.length) throw new Error(`《${name}》没有解析出章节。`);
    const firstText = source.chapters[0]?.text.slice(0, 4096) ?? "";
    const title = source.name.replace(/\.txt$/iu, "").trim();
    const author = headerValue(firstText, /作者\s*[:：]\s*([^\r\n]+)/u, "未标注");
    const scene = scenes.books.find((item) => item.title.normalize("NFC") === title.normalize("NFC"));
    const genre = headerValue(firstText, /(?:题材|类型)\s*[:：]\s*([^\r\n]+)/u, scene?.genre ?? "未分类");
    const edition = getEditionId(source);
    const book = await buildBookObject({ title, author, genre, chapters: source.chapters, editionId: edition }, prefix, stagingDir, scenes);
    unmatchedCards += book.unmatchedCards;
    totalSceneCards += book.totalCards;
    for (const row of book.objectRows) if (!objects.has(row.key)) objects.set(row.key, row);
    delete book.objectRows;
    delete book.unmatchedCards;
    delete book.totalCards;
    books.push(book);
  }
  if (totalSceneCards >= 20 && unmatchedCards / totalSceneCards > 0.02)
    throw new Error(`全局剧情卡未匹配率 ${((unmatchedCards / totalSceneCards) * 100).toFixed(1)}%（${unmatchedCards}/${totalSceneCards}）超过 2%，阻断发布。`);
  const catalog = { schemaVersion: 1, version: "", releaseSeq: 0, publishedAt: new Date().toISOString(), books };
  const catalogPlain = utf8(JSON.stringify(catalog));
  if (catalogPlain.byteLength > 16 * 1024 * 1024) throw new Error("目录解压后超过 16 MiB。");
  const catalogBytes = gzipSync(catalogPlain, { level: 9, mtime: 0 });
  if (catalogBytes.byteLength > 8 * 1024 * 1024) throw new Error("目录压缩后超过 8 MiB。");
  return { catalog, objects: [...objects.values()], stats: { bookCount: books.length, chapters: books.reduce((n, book) => n + book.chapterCount, 0), cards: totalSceneCards, matchedCards: books.reduce((n, book) => n + book.cardCount, 0), uniqueBlobs: [...objects.keys()].filter((key) => key.includes("/blobs/ch/")).length, unmatchedCards } };
}
