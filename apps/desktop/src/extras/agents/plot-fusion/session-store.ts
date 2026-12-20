import { createHash, randomUUID } from "node:crypto";
import { readdir, unlink } from "node:fs/promises";
import { join } from "node:path";
import {
  MAX_PLOT_FUSION_SLICE_BYTES,
  MAX_PLOT_FUSION_TURNS,
  resolveEffectivePlotNodeIds,
  estimateTextTokens,
  CONSERVATIVE_TEXT_TOKEN_WEIGHTS,
  PlotFusionKeySchema,
  PlotFusionSessionSchema,
  PlotFusionSessionSummarySchema,
  PlotFusionPatchSchema,
  PlotFusionSliceKeySchema,
  PlotFusionSliceCatalogSchema,
  type PlotFusionSession,
  type PlotFusionPatch,
  type PlotFusionCommittedTurn,
  type PlotFusionSliceCatalog,
  type PlotFusionInjectedBlock
} from "@maomaoxiezuo/contracts";
import { WireStore, losesPermission, type WireTurn } from "./wire-store";
import { secureStorage, type PlotFusionSecureStorage } from "./reference-cache";
import { FusionFiles, missing } from "./session-files";

type AccountResolver = () =>
  string | null | undefined | Promise<string | null | undefined>;

export function deriveSentCorpusManifest(
  turns: readonly PlotFusionCommittedTurn[],
  contextGeneration = 0
) {
  const sentManifest = new Map<string, PlotFusionInjectedBlock>();
  const currentTurns = turns.filter(
    (turn) => turn.contextGeneration === contextGeneration
  );
  for (const turn of currentTurns)
    for (const block of turn.injectedBlocks)
      sentManifest.set(block.blockId, { ...block });
  return {
    sentManifest,
    lastSentTreeHash: currentTurns.at(-1)?.treeHash
  };
}
function summary(s: PlotFusionSession) {
  return PlotFusionSessionSummarySchema.parse({
    ...s,
    turnCount: s.turns.length,
    blockCount: Object.keys(s.blocks).length
  });
}
export function rebuilt(
  s: PlotFusionSession,
  draftSummary?: string
): PlotFusionSession {
  return {
    ...s,
    contextGeneration: s.contextGeneration + 1,
    draftSummary: draftSummary?.trim() || undefined,
    corpusRootHash: null
  };
}
export function baseline(s: PlotFusionSession) {
  return JSON.stringify([
    s.createdAt,
    s.contextGeneration,
    s.turns.at(-1)?.turnId,
    // A reply prepared before a permission edit (including the first turn)
    // must not restore the no-longer-authorized wire on late completion.
    createHash("sha256")
      .update(
        JSON.stringify([s.tree, s.blocks, s.includeRawText, s.activeDraftId])
      )
      .digest("hex")
  ]);
}

export class PlotFusionSessionStore {
  private readonly userDataPath: string;
  private readonly accountResolver: AccountResolver;
  private readonly filesByAccount = new Map<string, FusionFiles>();
  private accountEpoch = 0;
  private wire: WireStore;
  get epoch() {
    return this.accountEpoch;
  }

  constructor(
    userDataPath: string,
    accountResolver: AccountResolver = () => null,
    storage: PlotFusionSecureStorage = secureStorage
  ) {
    this.wire = new WireStore(userDataPath, storage);
    this.userDataPath = userDataPath;
    this.accountResolver = accountResolver;
  }

  invalidateRuntimeCache(previousAccount?: string) {
    this.accountEpoch += 1;
    const accounts = new Set(
      [...this.filesByAccount.values()].map((files) => files.accountKey)
    );
    if (previousAccount) accounts.add(previousAccount);
    this.filesByAccount.clear();
    return this.wire.invalidate(accounts);
  }

  private async files() {
    const epoch = this.accountEpoch;
    const accountId = await this.accountResolver();
    this.assertEpoch(epoch);
    const accountKey = accountId
      ? createHash("sha256").update(accountId, "utf8").digest("hex")
      : "local";
    let files = this.filesByAccount.get(accountKey);
    if (!files) {
      files = new FusionFiles(this.userDataPath, accountId || "local", () =>
        this.assertEpoch(epoch)
      );
      this.filesByAccount.set(accountKey, files);
    }
    return { files, epoch };
  }
  assertEpoch(epoch: number) {
    if (epoch !== this.accountEpoch)
      throw new Error("账号已切换，请重新载入融梗会话。");
  }
  private path(files: FusionFiles, id: string) {
    return join(files.sessions, `${PlotFusionKeySchema.parse(id)}.json`);
  }
  private async read(files: FusionFiles, id: string) {
    const raw = await files.readJson(this.path(files, id));
    files.check();
    const s = PlotFusionSessionSchema.parse(raw);
    if (s.sessionId !== id) throw new Error("融梗会话标识不匹配。");
    // Migrate old plaintext worktree sessions on first read. Never replay a
    // legacy prefix whose authorization cannot be established.
    if (
      (raw as PlotFusionSession).turns.some((turn) => "userWireBlocks" in turn)
    ) {
      await this.wire.remove(files, id);
      await files.atomicJson(this.path(files, id), s);
    }
    files.check();
    return s;
  }
  private async index(files: FusionFiles) {
    try {
      const parsed = PlotFusionSessionSummarySchema.array().safeParse(
        await files.readJson(files.index)
      );
      if (parsed.success) return parsed.data;
    } catch (error) {
      if (!missing(error) && !(error instanceof SyntaxError)) throw error;
    }
    const rows = [];
    for (const file of await readdir(files.sessions))
      if (file.endsWith(".json"))
        rows.push(await this.read(files, file.slice(0, -5)).then(summary));
    return rows;
  }
  // Session rename is the commit point. Invalidate the derived index first:
  // a crash or an index write failure must never turn a durable turn into a retry.
  private async publish(files: FusionFiles, id: string, s?: PlotFusionSession) {
    const rows = (await this.index(files)).filter(
      (row) => row.sessionId !== id
    );
    files.check();
    await unlink(files.index).catch((error) => {
      if (!missing(error)) throw error;
    });
    files.check();
    if (s) {
      rows.unshift(summary(s));
      await files.atomicJson(this.path(files, id), s);
    } else await unlink(this.path(files, id));
    await files.atomicJson(files.index, rows).catch(() => undefined);
  }
  private async save(files: FusionFiles, value: PlotFusionSession) {
    files.check();
    const effective = resolveEffectivePlotNodeIds(value.tree);
    const s = PlotFusionSessionSchema.parse({
      ...value,
      styleAnchorNodeId:
        value.tree.find((n) => effective.has(n.nodeId) && n.styleAnchor)
          ?.nodeId ?? null,
      updatedAt: new Date().toISOString()
    });
    await this.publish(files, s.sessionId, s);
    return s;
  }
  async listSessions() {
    const { files, epoch } = await this.files();
    return files.locked(async () => {
      this.assertEpoch(epoch);
      return (await this.index(files)).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      );
    });
  }
  async getSession(id: string) {
    const { files, epoch } = await this.files();
    return files.locked(() => {
      this.assertEpoch(epoch);
      return this.read(files, id);
    });
  }
  private initial(id: string) {
    const now = new Date().toISOString();
    return PlotFusionSessionSchema.parse({
      sessionId: id,
      schemaVersion: 1,
      title: "新融梗会话",
      createdAt: now,
      updatedAt: now,
      blocks: {},
      tree: [],
      turns: [],
      treeVersion: 0,
      corpusRootHash: null
    });
  }
  private async applyPatch(
    files: FusionFiles,
    base: PlotFusionSession,
    patch: PlotFusionPatch
  ) {
    const changes = Object.fromEntries(
      Object.entries(PlotFusionPatchSchema.parse(patch)).filter(
        ([, value]) => value !== undefined
      )
    );
    const next = PlotFusionSessionSchema.parse({ ...base, ...changes });
    if (losesPermission(next)) {
      await this.wire.remove(files, base.sessionId);
      return this.save(files, rebuilt(next));
    }
    return this.save(files, next);
  }
  async createSession(patch: PlotFusionPatch = {}) {
    const { files, epoch } = await this.files();
    return files.locked(() => {
      this.assertEpoch(epoch);
      return this.applyPatch(files, this.initial(randomUUID()), patch);
    });
  }
  async updateSession(id: string, patch: PlotFusionPatch) {
    const { files } = await this.files();
    return files.locked(async () =>
      this.applyPatch(files, await this.read(files, id), patch)
    );
  }
  async wireTurns(s: PlotFusionSession, discard = false) {
    const { files } = await this.files();
    return files.locked(async () => {
      const current = await this.read(files, s.sessionId);
      if (baseline(current) !== baseline(s))
        throw new Error("融梗历史已变化，请重新载入。");
      if (discard) {
        await this.wire.remove(files, s.sessionId);
        return [];
      }
      return this.wire.read(files, current);
    });
  }
  async deleteSession(id: string) {
    const { files, epoch } = await this.files();
    return files.locked(async () => {
      this.assertEpoch(epoch);
      await this.read(files, id);
      await this.wire.remove(files, id);
      await this.publish(files, id);
      return true;
    });
  }
  async rebuildContext(id: string, draftSummary?: string) {
    const { files, epoch } = await this.files();
    return files.locked(async () => {
      this.assertEpoch(epoch);
      const current = await this.read(files, id);
      await this.wire.remove(files, id);
      return this.save(files, rebuilt(current, draftSummary));
    });
  }
  async commitTurn(
    id: string,
    turn: WireTurn,
    expected: string,
    reset = false,
    profilePromptHash?: string,
    expectedEpoch = this.accountEpoch
  ) {
    const { files, epoch } = await this.files();
    return files.locked(async () => {
      this.assertEpoch(epoch);
      const current = await this.read(files, id);
      this.assertEpoch(expectedEpoch);
      if (current.turns.length >= MAX_PLOT_FUSION_TURNS)
        throw new Error("融梗会话已达 400 轮，请新建会话。");
      if (
        baseline(current) !== expected ||
        current.turns.some(
          (t) => t.runId === turn.runId || t.turnId === turn.turnId
        )
      )
        throw new Error("融梗历史已变化，请重新载入。");
      const s = reset
        ? {
            ...current,
            contextGeneration: turn.contextGeneration,
            corpusRootHash: null
          }
        : current;
      if (
        (reset && turn.contextGeneration !== current.contextGeneration + 1) ||
        (!reset && turn.contextGeneration !== current.contextGeneration)
      )
        throw new Error("融梗上下文代次已变化，请重新载入。");
      const generationHasCorpus = s.turns.some(
        (previous) =>
          previous.contextGeneration === s.contextGeneration &&
          previous.injectedBlocks.length > 0
      );
      if (
        (generationHasCorpus || turn.injectedBlocks.length > 0) &&
        s.corpusRootHash &&
        s.corpusRootHash !== turn.corpusRootHash
      )
        throw new Error("冻结语料版本不一致。");
      const { userWireBlocks, ...visible } = turn;
      const next = PlotFusionSessionSchema.parse({
        ...s,
        profilePromptHash: profilePromptHash ?? s.profilePromptHash,
        draftSummary: undefined,
        turns: [
          ...s.turns,
          {
            ...visible,
            wireTokens: estimateTextTokens(
              userWireBlocks.join(""),
              CONSERVATIVE_TEXT_TOKEN_WEIGHTS
            )
          }
        ],
        corpusRootHash:
          generationHasCorpus || turn.injectedBlocks.length > 0
            ? turn.corpusRootHash
            : null,
        treeVersion: turn.treeVersion
      });
      await this.wire.append(files, s, turn);
      return this.save(files, next);
    });
  }
  private slicePath(
    files: FusionFiles,
    sourceId: string,
    revision: number,
    startChapterIndex: number,
    endChapterIndex: number
  ) {
    PlotFusionSliceKeySchema.parse({
      sourceId,
      revision,
      startChapterIndex,
      endChapterIndex
    });
    return join(
      files.slices,
      `${sourceId}-r${revision}-${startChapterIndex}-${endChapterIndex}.json`
    );
  }
  async getSlices(
    sourceId: string,
    revision: number,
    startChapterIndex: number,
    endChapterIndex: number
  ) {
    const { files, epoch } = await this.files();
    return files.locked(async () => {
      this.assertEpoch(epoch);
      try {
        const c = PlotFusionSliceCatalogSchema.parse(
          await files.readJson(
            this.slicePath(
              files,
              sourceId,
              revision,
              startChapterIndex,
              endChapterIndex
            ),
            MAX_PLOT_FUSION_SLICE_BYTES
          )
        );
        if (
          c.sourceId !== sourceId ||
          c.revision !== revision ||
          c.startChapterIndex !== startChapterIndex ||
          c.endChapterIndex !== endChapterIndex
        )
          throw new Error("切片版次或区间不匹配。");
        return c;
      } catch (error) {
        if (missing(error)) return null;
        throw error;
      }
    });
  }
  async saveSlices(input: PlotFusionSliceCatalog) {
    const { files, epoch } = await this.files();
    return files.locked(async () => {
      this.assertEpoch(epoch);
      const catalog = PlotFusionSliceCatalogSchema.parse(input);
      await files.atomicJson(
        this.slicePath(
          files,
          catalog.sourceId,
          catalog.revision,
          catalog.startChapterIndex,
          catalog.endChapterIndex
        ),
        catalog,
        MAX_PLOT_FUSION_SLICE_BYTES
      );
      return catalog;
    });
  }
}
