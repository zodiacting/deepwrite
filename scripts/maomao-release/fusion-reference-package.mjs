import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { describeSpan, validateTimeline } from "./generate-run-events.mjs";
import { reviewedScenes, scenePassage } from "./fusion-reference-passages.mjs";

export const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const slug = (prefix, value) => `${prefix}-${sha256(value).slice(0, 32)}`;
const utf8 = (value) => Buffer.from(value, "utf8");

function startMatches(text, quote, expected) {
  const found = text.indexOf(quote);
  if (found < 0 || text.indexOf(quote, found + 1) !== -1) return null;
  const startCodePoint = Array.from(text.slice(0, found)).length;
  if (startCodePoint !== expected) return null;
  return {
    startCodePoint,
    endCodePoint: startCodePoint + Array.from(quote).length
  };
}

function shelfWorkId(editionId) {
  return `src-${sha256(`shelf:${editionId}`).slice(0, 20)}`;
}

function eventCards(book, scenes) {
  const match = scenes.books.find(
    (item) =>
      item.workId === shelfWorkId(book.editionId) &&
      item.title.trim().normalize("NFC") === book.title.trim().normalize("NFC")
  );
  if (!match)
    return { legacyWorkIds: [], cards: [], unmatchedCards: 0, totalCards: 0 };
  const cards = [];
  const reviewed = reviewedScenes(match.workId);
  const chaptersByOrder = new Map(
    book.chapters.map((chapter) => [chapter.order, chapter])
  );
  const hasSyntheticPreface = book.chapters[0]?.title === "正文前内容";
  const cardKeys = new Set();
  const coveredChapters = new Set();
  let unmatchedCards = 0;
  let totalCards = 0;
  function resolveChapter(step) {
    if (!Number.isInteger(step.n)) return undefined;
    const direct = chaptersByOrder.get(step.n);
    if (direct && startMatches(direct.text, step.quote, step.start))
      return direct;
    if (!hasSyntheticPreface) return direct;
    const afterPreface = chaptersByOrder.get(step.n + 1);
    return afterPreface &&
      startMatches(afterPreface.text, step.quote, step.start)
      ? afterPreface
      : direct;
  }
  function card(label, summary, kind, steps, scene, options = {}) {
    totalCards += 1;
    const resolved = [];
    let valid = Array.isArray(steps) && steps.length > 0;
    for (const step of steps ?? []) {
      const chapter = resolveChapter(step);
      const range =
        chapter && startMatches(chapter.text, step.quote, step.start);
      if (!range || !chapter.chapterId) {
        valid = false;
        break;
      }
      resolved.push({ chapter, range, step });
    }
    if (!valid) {
      unmatchedCards += 1;
      return;
    }
    resolved.sort(
      (a, b) =>
        a.chapter.order - b.chapter.order ||
        a.range.startCodePoint - b.range.startCodePoint
    );
    const anchors = resolved.map(({ chapter, range, step }) => ({
      chapterId: chapter.chapterId,
      ...range,
      sha256: sha256(utf8(step.quote))
    }));
    const key = JSON.stringify([label, anchors]);
    if (cardKeys.has(key)) return;
    cardKeys.add(key);
    const orders = [
      ...new Set(
        resolved.map(({ chapter, step }) =>
          hasSyntheticPreface && chapter.order === step.n + 1
            ? step.n
            : chapter.order
        )
      )
    ].sort((a, b) => a - b);
    const first = resolved[0].chapter;
    const annotation = scene && reviewed.get(scene[0]);
    const passage =
      scene && scenePassage(first.text, anchors[0], scene, annotation);
    const firstEventStartCodePoint = resolved[0].range.startCodePoint;
    const fullChapterEvent =
      options.completeRange === true || orders.length > 1;
    let ranges = anchors;
    if (fullChapterEvent) {
      const selectedOrders = resolved.map(({ chapter }) => chapter.order);
      const firstOrder = Math.min(...selectedOrders);
      const lastOrder = Math.max(...selectedOrders);
      const chapters =
        options.completeRange === true
          ? [...chaptersByOrder.values()]
              .filter(
                (chapter) =>
                  chapter.order >= firstOrder && chapter.order <= lastOrder
              )
              .sort((a, b) => a.order - b.order)
          : [
              ...new Map(
                resolved.map(({ chapter }) => [chapter.chapterId, chapter])
              ).values()
            ].sort((a, b) => a.order - b.order);
      if (options.completeRange === true) {
        const printedStart = hasSyntheticPreface ? firstOrder - 1 : firstOrder;
        const printedEnd = hasSyntheticPreface ? lastOrder - 1 : lastOrder;
        orders.length = 0;
        for (let order = printedStart; order <= printedEnd; order += 1)
          orders.push(order);
      }
      ranges = chapters.map((chapter) => {
        const endCodePoint = Array.from(chapter.text).length;
        if (endCodePoint === 0) throw new Error("跨章事件不能引用空章节全文。");
        return {
          chapterId: chapter.chapterId,
          startCodePoint: 0,
          endCodePoint,
          sha256: sha256(utf8(chapter.text))
        };
      });
    }
    if (passage) {
      const { startCodePoint, endCodePoint } = passage;
      const selected = Array.from(first.text)
        .slice(startCodePoint, endCodePoint)
        .join("");
      const hash = sha256(utf8(selected));
      if (annotation) {
        if (annotation.sha256 !== hash)
          throw new Error("已核对的事件原文与当前版次不一致。");
        reviewed.delete(scene[0]);
      }
      ranges = [
        {
          chapterId: first.chapterId,
          startCodePoint,
          endCodePoint,
          sha256: hash
        }
      ];
    }
    if (!scene)
      for (const range of ranges) coveredChapters.add(range.chapterId);
    const consecutive = orders.every(
      (order, index) => index === 0 || order === orders[index - 1] + 1
    );
    const chapterLabel =
      orders.length === 1
        ? `${first.title}（共1章）`
        : consecutive
          ? `第${orders[0]}–${orders.at(-1)}章 · 共${orders.length}章`
          : orders.length <= 5
            ? `第${orders.join("、")}章 · 跨${orders.length}章`
            : `第${orders.slice(0, 4).join("、")}…${orders.at(-1)}章 · 跨${orders.length}章`;
    const firstTitle = first.title || `第${first.order}章`;
    const textLabel = fullChapterEvent
      ? "整章全文"
      : scene && annotation
        ? "事件原文"
        : scene
          ? passage
            ? "场景选段"
            : "原文摘句"
          : "事件原文";
    cards.push({
      blockId: slug(
        "card",
        `${match.workId}:${label}:${JSON.stringify(ranges)}${scene ? `:${scene[0]}` : ""}`
      ),
      blockRevision: passage || fullChapterEvent ? 2 : 1,
      title: label || firstTitle,
      summary,
      kind: scene ? (annotation ? "reviewed-event" : "scene-event") : kind,
      chapterLabel: `${chapterLabel} · ${textLabel}`,
      ranges,
      firstOrder: first.order,
      firstStartCodePoint: fullChapterEvent
        ? firstEventStartCodePoint
        : ranges[0].startCodePoint,
      lastOrder: resolved.at(-1).chapter.order,
      charCount: ranges.reduce(
        (total, range) => total + range.endCodePoint - range.startCodePoint,
        0
      )
    });
  }

  // Publish the curated long-running events first. A source scene that is not
  // covered by one of those events is still a real, selectable event; it must
  // not disappear just because the book has only a few cross-chapter groups.
  for (const trace of match.traces ?? []) {
    const eventSummary = trace.steps
      .map((step) => step.event)
      .filter(Boolean)
      .join("\n");
    const summary = eventSummary || trace.move;
    card(trace.label, summary, "reviewed-arc", trace.steps);
  }
  for (const episode of [
    match.episodes,
    ...(match.episodes?.extra ?? []),
    ...(match.episodes?.curated ?? []),
    ...(match.episodes?.auto ?? []),
    ...(match.episodes?.threads ?? [])
  ].filter((row) => row?.steps?.length)) {
    const summary =
      episode.summary ||
      episode.steps
        .map((step) => step.event)
        .filter(Boolean)
        .join("\n");
    card(
      episode.label,
      summary,
      match.episodes?.auto?.includes(episode)
        ? "auto-episode"
        : "reviewed-episode",
      episode.steps,
      undefined,
      { completeRange: episode.completeRange === true }
    );
  }
  const timeline = match.episodes?.timeline;
  if (timeline) {
    const body = book.chapters.slice(hasSyntheticPreface ? 1 : 0);
    validateTimeline(timeline, body.length);
    const witnesses = new Map();
    for (const [, , start, quote, , , , n] of match.scenes) {
      if (
        !witnesses.has(n) &&
        body[n - 1] &&
        startMatches(body[n - 1].text, quote, start)
      )
        witnesses.set(n, { n, quote, start });
    }
    // An existing continuous story with exactly the same full chapters is
    // already selectable. Preserve its identity for previously saved trees.
    const fullKeys = new Set(
      cards
        .filter((c) => c.chapterLabel.endsWith("整章全文"))
        .map((c) => c.ranges.map((r) => r.chapterId).join(":"))
    );
    for (const { from, to, label, summary } of timeline) {
      const span = body.slice(from - 1, to);
      if (fullKeys.has(span.map((c) => c.chapterId).join(":"))) continue;
      const steps = [...new Set([from, to])].map((n) => {
        const hit = witnesses.get(n);
        if (hit) return hit;
        const chapter = body[n - 1];
        if (!chapter || !chapter.text)
          throw new Error(`《${book.title}》事件边界无法核对：${from}–${to}`);
        return { n, quote: chapter.text, start: 0 };
      });
      const before = cards.length;
      card(
        label,
        summary || describeSpan(span).summary,
        summary ? "editorial-episode" : "auto-episode",
        steps,
        undefined,
        { completeRange: true }
      );
      const item = cards.at(-1);
      if (
        cards.length !== before + 1 ||
        !item.summary ||
        item.ranges.length !== span.length ||
        item.ranges.some(
          (r, i) =>
            r.chapterId !== span[i].chapterId ||
            r.startCodePoint !== 0 ||
            r.endCodePoint !== Array.from(span[i].text).length ||
            r.sha256 !== sha256(utf8(span[i].text))
        )
      )
        throw new Error(`《${book.title}》完整事件正文缺失：${from}–${to}`);
    }
  }
  for (const scene of match.scenes ?? []) {
    const [
      id,
      chapterTitle,
      start,
      quote,
      eventId,
      appealId,
      focusId,
      n,
      ,
      kind
    ] = scene;
    const chapter = resolveChapter({ n, quote, start });
    const annotation = reviewed.get(id);
    // Keep independently verified single events. Do not republish every
    // chapter's local scene once the full episode already contains it.
    if (!annotation && coveredChapters.has(chapter?.chapterId)) continue;
    const event = annotation?.event ?? match.words[eventId];
    const summary = [
      event,
      match.words[appealId] && `写法：${match.words[appealId]}`,
      kind && `分类：${kind}`,
      match.words[focusId]
    ]
      .filter((text) => typeof text === "string" && text.trim())
      .join("\n");
    card(
      event || kind || chapterTitle || `事件 ${id}`,
      summary || "原书事件证据",
      annotation ? "reviewed-event" : "scene-event",
      [{ n, quote, start }],
      scene
    );
  }
  if (reviewed.size)
    throw new Error("部分已核对的事件缺少原始引文或章节，阻断发布。");
  const kindRank = {
    "auto-episode": 0,
    "editorial-episode": 0,
    "reviewed-episode": 0,
    "reviewed-arc": 1,
    "reviewed-event": 2,
    "scene-event": 3
  };
  cards.sort(
    (a, b) =>
      a.firstOrder - b.firstOrder ||
      a.firstStartCodePoint - b.firstStartCodePoint ||
      a.lastOrder - b.lastOrder ||
      kindRank[a.kind] - kindRank[b.kind] ||
      a.title.localeCompare(b.title, "zh-CN")
  );
  for (const item of cards) {
    delete item.firstOrder;
    delete item.firstStartCodePoint;
    delete item.lastOrder;
  }
  if (totalCards >= 20 && unmatchedCards / totalCards > 0.1)
    throw new Error(
      `《${book.title}》事件卡未匹配率 ${((unmatchedCards / totalCards) * 100).toFixed(1)}%（${unmatchedCards}/${totalCards}）超过 10%，阻断发布。`
    );
  return { legacyWorkIds: [match.workId], cards, unmatchedCards, totalCards };
}

function headerValue(text, pattern, fallback) {
  return text.match(pattern)?.[1]?.trim() || fallback;
}

export { eventCards };

export async function buildBookObject(book, prefix, stagingDir, scenes) {
  if (book.chapters.length === 0) throw new Error("单本参考书没有章节。");
  if (book.chapters.length > 20_000) throw new Error("单本参考书章节过多。");
  const orders = new Set();
  for (const chapter of book.chapters) {
    if (!Number.isInteger(chapter.order) || chapter.order < 1)
      throw new Error(`章节序号必须为正整数：${chapter.order}`);
    if (orders.has(chapter.order))
      throw new Error(`章节序号重复：${chapter.order}`);
    orders.add(chapter.order);
  }
  const normalized = [...book.chapters]
    .sort((a, b) => a.order - b.order)
    .map((chapter) => ({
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
    if (text.byteLength > 16 * 1024 * 1024)
      throw new Error("单章解压后超过 16 MiB。");
    const compressed = gzipSync(text, { level: 9, mtime: 0 });
    if (compressed.byteLength > 4 * 1024 * 1024)
      throw new Error("单章正文压缩后超过 4 MiB。");
    const textSha256 = sha256(text);
    const chapterId = slug(
      "ch",
      `${editionId}:${chapter.order}:${chapter.title}`
    );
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
    objectRows.push({
      key: blobKey,
      path: localPath,
      sha256: sha256(compressed),
      bytes: compressed.byteLength
    });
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
  const matched = eventCards(sceneBook, scenes);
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
  if (indexPlain.byteLength > 16 * 1024 * 1024)
    throw new Error("单书索引解压后超过 16 MiB。");
  const indexBytes = gzipSync(indexPlain, { level: 9, mtime: 0 });
  if (indexBytes.byteLength > 8 * 1024 * 1024)
    throw new Error("单书索引压缩后超过 8 MiB。");
  const indexSha256 = sha256(indexBytes);
  const indexKey = `${prefix}/books/${catalogBookId}/${editionId}/index-${indexSha256}.json.gz`;
  const indexPath = join(
    stagingDir,
    `${catalogBookId}-${editionId}.index.json.gz`
  );
  await writeFile(indexPath, indexBytes, { mode: 0o600 });
  objectRows.push({
    key: indexKey,
    path: indexPath,
    sha256: sha256(indexBytes),
    bytes: indexBytes.byteLength
  });
  return {
    catalogBookId,
    legacyWorkIds: matched.legacyWorkIds,
    editionId,
    title: book.title,
    author: book.author,
    genre: book.genre,
    chapterCount: chapters.length,
    totalChars: chapters.reduce(
      (total, chapter) => total + chapter.charCount,
      0
    ),
    cardCount: matched.cards.length,
    fullChapterCardCount: matched.cards.filter((card) =>
      card.chapterLabel.endsWith(" · 整章全文")
    ).length,
    fullChapterRangeCount: matched.cards
      .filter((card) => card.chapterLabel.endsWith(" · 整章全文"))
      .reduce((total, card) => total + card.ranges.length, 0),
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
    .filter(
      (entry) =>
        entry.isFile() &&
        !entry.name.startsWith(".") &&
        extname(entry.name).toLowerCase() === ".txt"
    )
    .map((entry) => entry.name)
    .sort((left, right) =>
      left.localeCompare(right, "zh-CN", { numeric: true })
    );
  if (!names.length) throw new Error("指定目录没有 TXT 书稿。");
  if (!queuePath) return names;
  const queue = JSON.parse(await readFile(queuePath, "utf8"));
  if (!Array.isArray(queue.books))
    throw new Error("queue.json 的 books 列表无效。");
  const selected = queue.books.map((book) => book.name);
  if (
    selected.some(
      (name) =>
        typeof name !== "string" ||
        basename(name) !== name ||
        !names.includes(name)
    )
  )
    throw new Error("queue.json 引用了目录外或不存在的书稿。");
  return selected;
}

export async function stagePackage({
  directory,
  names,
  prefix,
  stagingDir,
  scenes,
  readSource,
  getEditionId
}) {
  if (names.length === 0) throw new Error("书目不能为空。");
  if (names.length > 10_000)
    throw new Error("单次发布书目不能超过 10,000 本。");
  await mkdir(stagingDir, { recursive: true, mode: 0o700 });
  if (
    scenes.books.some((b) => b.episodes?.timeline) &&
    (scenes.books.length !== names.length ||
      scenes.books.some(
        (b) =>
          !b.episodes?.timeline?.length ||
          !names.some(
            (name) =>
              basename(name, extname(name)).normalize("NFC") ===
              b.title.normalize("NFC")
          )
      ))
  )
    throw new Error("官方时间线未覆盖全书目，阻断发布。");
  const books = [];
  const objects = new Map();
  let unmatchedCards = 0;
  let totalEventCards = 0;
  let fullChapterCards = 0;
  let fullChapterRanges = 0;
  for (const name of names) {
    const source = await readSource(join(directory, name));
    if (!source.chapters.length) throw new Error(`《${name}》没有解析出章节。`);
    const firstText = source.chapters[0]?.text.slice(0, 4096) ?? "";
    const title = source.name.replace(/\.txt$/iu, "").trim();
    const author = headerValue(
      firstText,
      /作者\s*[:：]\s*([^\r\n]+)/u,
      "未标注"
    );
    const scene = scenes.books.find(
      (item) => item.title.normalize("NFC") === title.normalize("NFC")
    );
    const genre = headerValue(
      firstText,
      /(?:题材|类型)\s*[:：]\s*([^\r\n]+)/u,
      scene?.genre ?? "未分类"
    );
    const edition = getEditionId(source);
    const book = await buildBookObject(
      { title, author, genre, chapters: source.chapters, editionId: edition },
      prefix,
      stagingDir,
      scenes
    );
    unmatchedCards += book.unmatchedCards;
    totalEventCards += book.totalCards;
    fullChapterCards += book.fullChapterCardCount;
    fullChapterRanges += book.fullChapterRangeCount;
    for (const row of book.objectRows)
      if (!objects.has(row.key)) objects.set(row.key, row);
    delete book.objectRows;
    delete book.unmatchedCards;
    delete book.totalCards;
    books.push(book);
  }
  if (totalEventCards >= 20 && unmatchedCards / totalEventCards > 0.02)
    throw new Error(
      `全局剧情卡未匹配率 ${((unmatchedCards / totalEventCards) * 100).toFixed(1)}%（${unmatchedCards}/${totalEventCards}）超过 2%，阻断发布。`
    );
  const catalog = {
    schemaVersion: 1,
    version: "",
    releaseSeq: 0,
    publishedAt: new Date().toISOString(),
    books
  };
  const catalogPlain = utf8(JSON.stringify(catalog));
  if (catalogPlain.byteLength > 16 * 1024 * 1024)
    throw new Error("目录解压后超过 16 MiB。");
  const catalogBytes = gzipSync(catalogPlain, { level: 9, mtime: 0 });
  if (catalogBytes.byteLength > 8 * 1024 * 1024)
    throw new Error("目录压缩后超过 8 MiB。");
  return {
    catalog,
    objects: [...objects.values()],
    stats: {
      bookCount: books.length,
      chapters: books.reduce((n, book) => n + book.chapterCount, 0),
      cards: totalEventCards,
      matchedCards: books.reduce((n, book) => n + book.cardCount, 0),
      fullChapterCards,
      fullChapterRanges,
      uniqueBlobs: [...objects.keys()].filter((key) =>
        key.includes("/blobs/ch/")
      ).length,
      unmatchedCards
    }
  };
}
