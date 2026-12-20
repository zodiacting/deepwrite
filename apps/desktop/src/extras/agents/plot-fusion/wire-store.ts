import {
  resolveEffectivePlotNodeIds,
  MAX_PLOT_FUSION_SESSION_BYTES,
  type PlotFusionSession,
  type PlotFusionCommittedTurn
} from "@maomaoxiezuo/contracts";
import {
  PlotFusionReferenceCache,
  type PlotFusionSecureStorage,
  type ReferenceContext
} from "./reference-cache";
import type { FusionFiles } from "./session-files";

export type WireTurn = PlotFusionCommittedTurn & { userWireBlocks: string[] };
// Revoking permission in the editor is effective on save, even if the author
// never sends another message. Retain the visible transcript, not the prefix.
export function losesPermission(s: PlotFusionSession) {
  const effective = resolveEffectivePlotNodeIds(s.tree);
  const modes = new Map<string, boolean>();
  for (const n of s.tree)
    if (effective.has(n.nodeId))
      modes.set(
        n.blockId,
        !!modes.get(n.blockId) ||
          n.rawTextOverride === "force_on" ||
          (n.rawTextOverride === "inherit" && s.includeRawText)
      );
  return s.turns.some(
    (t) =>
      t.contextGeneration === s.contextGeneration &&
      t.injectedBlocks.some(
        (b) =>
          !modes.has(b.blockId) ||
          (b.mode === "fulltext" && !modes.get(b.blockId))
      )
  );
}
export class WireStore {
  private readonly cache: PlotFusionReferenceCache;
  private controller = new AbortController();
  private epoch = 0;
  constructor(root: string, storage: PlotFusionSecureStorage) {
    this.cache = new PlotFusionReferenceCache(
      root,
      () => null,
      storage,
      "wire-cache"
    );
  }
  invalidate(accounts: Set<string>) {
    this.controller.abort();
    this.controller = new AbortController();
    this.epoch++;
    this.cache.invalidateRuntimeCache();
    return Promise.all([...accounts].map((id) => this.cache.clearAccount(id)));
  }
  private context(files: FusionFiles): ReferenceContext {
    files.check();
    return Object.freeze({
      accountId: files.accountKey,
      epoch: this.epoch,
      signal: this.controller.signal
    });
  }
  async remove(files: FusionFiles, id: string) {
    await this.cache.remove(id, this.context(files));
    files.check();
  }
  async read(
    files: FusionFiles,
    s: PlotFusionSession
  ): Promise<WireTurn[] | null> {
    const turns = s.turns.filter(
      (t) => t.contextGeneration === s.contextGeneration
    );
    if (!turns.length) return [];
    const raw = await this.cache.get(s.sessionId, this.context(files));
    files.check();
    if (!raw) return null;
    try {
      const entries = JSON.parse(raw.toString()) as [string, string[]][];
      if (
        entries.length !== turns.length ||
        turns.some((t, i) => entries[i]?.[0] !== t.turnId)
      )
        return null;
      return turns.map((turn, i) => ({
        ...turn,
        userWireBlocks: entries[i]![1]
      }));
    } finally {
      raw.fill(0);
    }
  }
  async append(files: FusionFiles, s: PlotFusionSession, turn: WireTurn) {
    const prior = await this.read(files, s);
    files.check();
    if (!prior) throw new Error("融梗私有上下文已失效，请重新载入。");
    const data = Buffer.from(
      JSON.stringify([...prior, turn].map((t) => [t.turnId, t.userWireBlocks]))
    );
    try {
      if (data.length > MAX_PLOT_FUSION_SESSION_BYTES)
        throw new Error("融梗上下文过大，请重建。");
      await this.cache.set(s.sessionId, data, this.context(files));
      files.check();
    } finally {
      data.fill(0);
    }
  }
}
