import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import {
  PlotFusionPrefetchStatusSchema,
  PlotFusionReferenceBookIndexSchema,
  PlotFusionReferenceCatalogLoadSchema,
  PlotFusionReferenceCatalogSchema,
  PlotFusionReferenceManifestSchema,
  type PlotFusionPrefetchStatus,
  type PlotFusionReferenceBookIndex,
  type PlotFusionReferenceCatalog,
  type PlotFusionReferenceSourceRef
} from "@maomaoxiezuo/contracts";
import {
  PlotFusionReferenceCache,
  secureStorage,
  type ReferenceContext
} from "./reference-cache";
import {
  AccessDenied,
  NetworkFailure,
  ReferenceTransport,
  type AuthService,
  type SignedObject
} from "./reference-transport";
import { invalidatePlotFusionRuntimeCaches } from "./runtime-cache";
export type { AuthService } from "./reference-transport";
const MAX_INDEX_BYTES = 8 * 1024 * 1024;
const MAX_BLOB_BYTES = 4 * 1024 * 1024;
const MAX_INFLATED_BYTES = 16 * 1024 * 1024;
const sha256 = (value: Uint8Array | string) =>
  createHash("sha256").update(value).digest("hex");

type Fetcher = typeof fetch;
type ManifestReply = {
  manifest: unknown;
  catalogUrl: string;
  catalogExpiresAt: string;
};
type ReferenceCacheLike = Pick<
  PlotFusionReferenceCache,
  "get" | "set" | "invalidateRuntimeCache"
> &
  Partial<Pick<PlotFusionReferenceCache, "clearAccount">>;

export type ReferenceTextSegment = {
  chapterId: string;
  startCodePoint: number;
  endCodePoint: number;
  text: string;
};

/** Keep event evidence ordered and remove duplicate/overlapping ranges. */
export function mergeReferenceTextSegments(
  segments: readonly ReferenceTextSegment[],
  chapters: readonly Pick<
    PlotFusionReferenceBookIndex["chapters"][number],
    "chapterId"
  >[]
) {
  const chapterOrder = new Map(
    chapters.map((chapter, position) => [chapter.chapterId, position])
  );
  const merged: ReferenceTextSegment[] = [];
  for (const current of [...segments].sort(
    (a, b) =>
      (chapterOrder.get(a.chapterId) ?? Number.MAX_SAFE_INTEGER) -
        (chapterOrder.get(b.chapterId) ?? Number.MAX_SAFE_INTEGER) ||
      a.startCodePoint - b.startCodePoint ||
      a.endCodePoint - b.endCodePoint
  )) {
    const previous = merged.at(-1);
    if (!previous || previous.chapterId !== current.chapterId) {
      merged.push({ ...current });
      continue;
    }
    if (current.startCodePoint >= previous.endCodePoint) {
      merged.push({ ...current });
      continue;
    }
    if (current.endCodePoint <= previous.endCodePoint) continue;
    const overlap = previous.endCodePoint - current.startCodePoint;
    previous.endCodePoint = current.endCodePoint;
    previous.text += Array.from(current.text).slice(overlap).join("");
  }
  return merged;
}

export class PlotFusionReferenceLibrary {
  private epoch = 0;
  private controller = new AbortController();
  private account?: string;
  private transport: ReferenceTransport;
  private revoked = new Set<string>();
  private catalog?: {
    manifest: ReturnType<typeof PlotFusionReferenceManifestSchema.parse>;
    catalog: PlotFusionReferenceCatalog;
    until: number;
  };
  private readonly inFlight = new Map<string, Promise<Buffer>>();
  private pool = { active: 0, queue: [] as Array<() => void> };
  private readonly cache: ReferenceCacheLike;

  private readonly getAccountId: () =>
    string | null | undefined | Promise<string | null | undefined>;

  constructor(
    userDataPath: string,
    options: {
      auth?: AuthService;
      fetcher?: Fetcher;
      getAccountId?: () =>
        string | null | undefined | Promise<string | null | undefined>;
      cache?: ReferenceCacheLike;
    } = {}
  ) {
    this.transport = new ReferenceTransport(
      options.auth,
      options.fetcher ?? fetch,
      (ctx) => this.check(ctx),
      (ctx) => this.revoke(ctx)
    );
    this.getAccountId = options.getAccountId ?? (() => null);
    this.cache =
      options.cache ??
      new PlotFusionReferenceCache(
        userDataPath,
        this.getAccountId,
        secureStorage
      );
  }

  invalidateRuntimeCache(previousAccount?: string) {
    this.epoch += 1;
    this.controller.abort();
    // Detach old waiters even if a transport ignores cancellation. Old
    // finally blocks release their own pool, not slots of the next account.
    const oldPool = this.pool;
    this.pool = { active: 0, queue: [] };
    for (const resume of oldPool.queue.splice(0)) resume();
    this.controller = new AbortController();
    delete this.account;
    delete this.catalog;
    this.inFlight.clear();
    this.cache.invalidateRuntimeCache();
    if (previousAccount) return this.cache.clearAccount?.(previousAccount);
  }

  private check(ctx: ReferenceContext) {
    if (ctx.signal.reason instanceof AccessDenied) throw ctx.signal.reason;
    if (ctx.epoch !== this.epoch || ctx.signal.aborted)
      throw new Error("账号已切换，请重新载入参考书库。");
  }
  private async context() {
    const epoch = this.epoch,
      signal = this.controller.signal;
    const accountId = (await this.getAccountId()) || "local";
    const ctx = Object.freeze({ accountId, epoch, signal });
    this.check(ctx);
    if (this.account && this.account !== accountId) {
      this.invalidateRuntimeCache();
      throw new Error("账号已切换，请重新载入参考书库。");
    }
    this.account = accountId;
    return ctx;
  }
  private async revoke(ctx: ReferenceContext): Promise<never> {
    this.check(ctx);
    this.revoked.add(ctx.accountId);
    this.controller.abort(new AccessDenied());
    this.invalidateRuntimeCache();
    await Promise.allSettled([
      invalidatePlotFusionRuntimeCaches(ctx.accountId),
      this.cache.clearAccount?.(ctx.accountId)
    ]);
    throw new AccessDenied();
  }
  private async catalogFromReply(
    ctx: ReferenceContext,
    reply: ManifestReply,
    offline = false
  ) {
    this.check(ctx);
    const manifest = PlotFusionReferenceManifestSchema.parse(reply.manifest);
    const key = `catalog:${manifest.releaseSeq}:${manifest.catalogSha256}`;
    const cached = await this.cache.get(key, ctx);
    this.check(ctx);
    if (!cached && offline) throw new Error("离线目录不可用。");
    const bytes =
      cached ??
      (await this.transport.download(ctx, reply.catalogUrl, MAX_INDEX_BYTES));
    this.check(ctx);
    if (
      bytes.byteLength !== manifest.catalogBytes ||
      sha256(bytes) !== manifest.catalogSha256
    )
      throw new Error("官方参考书库目录完整性校验失败。");
    const uncompressed = gunzipSync(bytes, {
      maxOutputLength: MAX_INFLATED_BYTES
    });
    if (sha256(uncompressed) !== manifest.catalogUncompressedSha256)
      throw new Error("官方参考书库目录摘要校验失败。");
    const catalog = PlotFusionReferenceCatalogSchema.parse(
      JSON.parse(uncompressed.toString("utf8"))
    );
    if (
      catalog.releaseSeq !== manifest.releaseSeq ||
      catalog.books.length !== manifest.bookCount
    )
      throw new Error("官方参考书库目录版本不一致。");
    if (!cached) {
      await this.cache.set(key, bytes, ctx);
      this.check(ctx);
    }
    return { manifest, catalog };
  }
  private async loadCatalog(ctx: ReferenceContext, force = false) {
    this.check(ctx);
    if (!force && this.catalog && this.catalog.until > Date.now())
      return this.catalog;
    delete this.catalog;
    let reply: ManifestReply;
    try {
      reply = await this.transport.request<ManifestReply>(
        ctx,
        `/api/desktop/fusion-library/manifest${force ? "?refresh=1" : ""}`
      );
      this.check(ctx);
    } catch (error) {
      this.checkUnlessDenied(ctx, error);
      if (!(error instanceof NetworkFailure) || this.revoked.has(ctx.accountId))
        throw error;
      const cached = await this.cache.get("last-manifest", ctx);
      this.check(ctx);
      if (!cached) throw error;
      const saved = JSON.parse(cached.toString()) as ManifestReply & {
        until: number;
      };
      if (
        !Number.isFinite(saved.until) ||
        saved.until <= Date.now() ||
        saved.until > Date.now() + 900000
      )
        throw error;
      const verified = await this.catalogFromReply(ctx, saved, true);
      this.check(ctx);
      if (saved.until <= Date.now()) throw error;
      return (this.catalog = { ...verified, until: saved.until });
    }
    // Never persist a signed URL, extend an offline grant on a cache hit, or
    // fall back to a previous release after an invalid online response.
    this.revoked.add(ctx.accountId);
    const verified = await this.catalogFromReply(ctx, reply);
    this.check(ctx);
    const until = Math.min(
      Date.now() + 900000,
      Date.parse(reply.catalogExpiresAt) || 0
    );
    await this.cache.set(
      "last-manifest",
      Buffer.from(JSON.stringify({ manifest: verified.manifest, until })),
      ctx
    );
    this.check(ctx);
    this.revoked.delete(ctx.accountId);
    return (this.catalog = { ...verified, until });
  }
  private checkUnlessDenied(ctx: ReferenceContext, error: unknown) {
    if (!(error instanceof AccessDenied)) this.check(ctx);
  }
  async refreshCatalog(force = false) {
    const ctx = await this.context();
    this.check(ctx);
    try {
      const { manifest, catalog } = await this.loadCatalog(ctx, force);
      this.check(ctx);
      return PlotFusionReferenceCatalogLoadSchema.parse({
        ready: true,
        manifest,
        catalog
      });
    } catch (error) {
      this.checkUnlessDenied(ctx, error);
      return PlotFusionReferenceCatalogLoadSchema.parse({
        ready: false,
        message:
          error instanceof Error
            ? error.message.slice(0, 1000)
            : "官方参考书库暂不可用。"
      });
    }
  }
  async listSources() {
    const epoch = this.epoch;
    const result = await this.refreshCatalog(false);
    if (epoch !== this.epoch) return [];
    if (!result.ready || !result.catalog) return [];
    return result.catalog.books.map((book) => ({
      kind: "reference" as const,
      id: `${book.catalogBookId}:${book.editionId}`,
      title: `${book.title} · ${book.author}`,
      chapterCount: book.chapterCount,
      catalogBookId: book.catalogBookId,
      editionId: book.editionId
    }));
  }

  async getBookIndex(
    catalogBookId: string,
    editionId: string
  ): Promise<PlotFusionReferenceBookIndex> {
    const ctx = await this.context();
    this.check(ctx);
    const index = await this.index(ctx, catalogBookId, editionId);
    this.check(ctx);
    return index;
  }
  private async index(
    ctx: ReferenceContext,
    catalogBookId: string,
    editionId: string
  ) {
    const catalog = await this.loadCatalog(ctx);
    this.check(ctx);
    const book = catalog.catalog.books.find(
      (item) =>
        item.catalogBookId === catalogBookId && item.editionId === editionId
    );
    if (!book) throw new Error("官方参考书版本不存在，请刷新目录。");
    const key = `index:${catalog.manifest.releaseSeq}:${book.indexSha256}`;
    const base = `books/${catalogBookId}/${editionId}/index`;
    if (
      ![`${base}.json.gz`, `${base}-${book.indexSha256}.json.gz`].some(
        (suffix) =>
          book.indexKey === suffix || book.indexKey.endsWith(`/${suffix}`)
      )
    )
      throw new Error("参考书索引键不匹配。");
    const cached = await this.cache.get(key, ctx);
    this.check(ctx);
    let bytes = cached;
    if (!bytes) {
      const signed = await this.transport.sign(ctx, [{ key: book.indexKey }]);
      this.check(ctx);
      bytes = await this.transport.download(
        ctx,
        signed.get(book.indexKey)!.url,
        MAX_INDEX_BYTES
      );
      this.check(ctx);
    }
    if (
      bytes.byteLength !== book.indexBytes ||
      sha256(bytes) !== book.indexSha256
    )
      throw new Error("官方参考书索引完整性校验失败。");
    const value = gunzipSync(bytes, { maxOutputLength: MAX_INFLATED_BYTES });
    const index = PlotFusionReferenceBookIndexSchema.parse(
      JSON.parse(value.toString("utf8"))
    );
    if (index.catalogBookId !== catalogBookId || index.editionId !== editionId)
      throw new Error("官方参考书索引版本不匹配。");
    if (!cached) {
      await this.cache.set(key, bytes, ctx);
      this.check(ctx);
    }
    return index;
  }
  private async pooled<T>(
    ctx: ReferenceContext,
    work: () => Promise<T>
  ): Promise<T> {
    const pool = this.pool;
    if (pool.active >= 4)
      await new Promise<void>((resolve) => pool.queue.push(resolve));
    else pool.active += 1;
    try {
      this.check(ctx);
      const result = await work();
      this.check(ctx);
      return result;
    } finally {
      const next = pool.queue.shift();
      if (next) next();
      else pool.active -= 1;
    }
  }

  private async chapterText(
    ctx: ReferenceContext,
    catalogBookId: string,
    chapterId: string,
    index: PlotFusionReferenceBookIndex,
    signedBatch?: Map<string, SignedObject>
  ) {
    this.check(ctx);
    const chapter = index.chapters.find((item) => item.chapterId === chapterId);
    if (!chapter) throw new Error("官方参考书章节不存在。");
    const key = `blob:${chapter.textSha256}:${chapter.blobSha256}`;
    const read = async () => {
      this.check(ctx);
      const cached = await this.cache.get(key, ctx);
      this.check(ctx);
      if (cached) return cached;
      const signed =
        signedBatch?.get(chapter.blobKey) ??
        (
          await this.transport.sign(ctx, [
            { key: chapter.blobKey, bookId: catalogBookId }
          ])
        ).get(chapter.blobKey)!;
      this.check(ctx);
      const bytes = await this.transport.download(
        ctx,
        signed.url,
        MAX_BLOB_BYTES
      );
      this.check(ctx);
      if (
        bytes.byteLength !== chapter.blobBytes ||
        sha256(bytes) !== chapter.blobSha256
      )
        throw new Error(
          `《${index.title}》${chapter.title}原文压缩包校验失败。`
        );
      const plain = gunzipSync(bytes, { maxOutputLength: MAX_INFLATED_BYTES });
      if (sha256(plain) !== chapter.textSha256)
        throw new Error(`《${index.title}》${chapter.title}原文摘要校验失败。`);
      await this.cache.set(key, bytes, ctx);
      this.check(ctx);
      return bytes;
    };
    let task = this.inFlight.get(key);
    if (!task) {
      task = this.pooled(ctx, read);
      this.inFlight.set(key, task);
      const promise = task;
      void task
        .finally(() => {
          if (this.inFlight.get(key) === promise) this.inFlight.delete(key);
        })
        .catch(() => undefined);
    }
    const bytes = await task;
    this.check(ctx);
    const plainBytes = gunzipSync(bytes, {
      maxOutputLength: MAX_INFLATED_BYTES
    });
    if (sha256(plainBytes) !== chapter.textSha256)
      throw new Error(`《${index.title}》${chapter.title}原文摘要校验失败。`);
    const plain = plainBytes.toString("utf8");
    if (Array.from(plain).length !== chapter.codePointLength)
      throw new Error(`《${index.title}》${chapter.title}字符范围校验失败。`);
    return plain;
  }

  async readBlock(ref: PlotFusionReferenceSourceRef) {
    const ctx = await this.context();
    this.check(ctx);
    const index = await this.index(ctx, ref.catalogBookId, ref.editionId);
    this.check(ctx);
    const rawSegments: ReferenceTextSegment[] = [];
    for (const range of ref.ranges) {
      const chapter = index.chapters.find(
        (item) => item.chapterId === range.chapterId
      );
      if (!chapter || range.endCodePoint > chapter.codePointLength)
        throw new Error(`《${index.title}》章节范围已变化，请刷新后重选。`);
      const fullText = await this.chapterText(
        ctx,
        ref.catalogBookId,
        range.chapterId,
        index
      );
      this.check(ctx);
      const text = Array.from(fullText)
        .slice(range.startCodePoint, range.endCodePoint)
        .join("");
      if (sha256(text) !== range.sha256)
        throw new Error(
          `《${index.title}》${chapter.title}选区摘要不匹配，请重新选择。`
        );
      rawSegments.push({
        chapterId: chapter.chapterId,
        startCodePoint: range.startCodePoint,
        endCodePoint: range.endCodePoint,
        text
      });
    }
    const segments = mergeReferenceTextSegments(rawSegments, index.chapters);
    return {
      index,
      segments,
      text: segments.map((segment) => segment.text).join("\n\n")
    };
  }

  async prefetch(
    blocks: readonly PlotFusionReferenceSourceRef[]
  ): Promise<PlotFusionPrefetchStatus> {
    const ctx = await this.context();
    this.check(ctx);
    const unique = new Map<
      string,
      {
        bookId: string;
        editionId: string;
        chapterId: string;
        title: string;
        index: PlotFusionReferenceBookIndex;
      }
    >();
    for (const block of blocks) {
      const index = await this.index(ctx, block.catalogBookId, block.editionId);
      this.check(ctx);
      for (const range of block.ranges) {
        const chapter = index.chapters.find(
          (item) => item.chapterId === range.chapterId
        );
        if (!chapter) continue;
        unique.set(
          `${block.catalogBookId}:${block.editionId}:${chapter.chapterId}`,
          {
            bookId: block.catalogBookId,
            editionId: block.editionId,
            chapterId: chapter.chapterId,
            title: `${index.title} · ${chapter.title}`,
            index
          }
        );
      }
    }
    const missingChapters: PlotFusionPrefetchStatus["missingChapters"] = [];
    let readyChapters = 0;
    const pending = [...unique.values()];
    for (let i = 0; i < pending.length; i += 64) {
      const batch = pending.slice(i, i + 64);
      const missing: { key: string; bookId: string }[] = [];
      for (const row of batch) {
        const chapter = row.index.chapters.find(
          (c) => c.chapterId === row.chapterId
        )!;
        const key = `blob:${chapter.textSha256}:${chapter.blobSha256}`;
        const cached = await this.cache.get(key, ctx);
        this.check(ctx);
        if (!cached && !this.inFlight.has(key))
          missing.push({ key: chapter.blobKey, bookId: row.bookId });
      }
      const signed = await this.transport.sign(ctx, missing);
      this.check(ctx);
      await Promise.all(
        batch.map(async (chapter) => {
          try {
            await this.chapterText(
              ctx,
              chapter.bookId,
              chapter.chapterId,
              chapter.index,
              signed
            );
            this.check(ctx);
            readyChapters += 1;
          } catch (error) {
            if (error instanceof AccessDenied) throw error;
            this.check(ctx);
            missingChapters.push({
              catalogBookId: chapter.bookId,
              editionId: chapter.editionId,
              chapterId: chapter.chapterId,
              title: chapter.title,
              reason:
                error instanceof Error
                  ? error.message.slice(0, 1000)
                  : "下载失败。"
            });
          }
        })
      );
      this.check(ctx);
    }
    return PlotFusionPrefetchStatusSchema.parse({
      readyChapters,
      totalChapters: unique.size,
      missingChapters
    });
  }
}
