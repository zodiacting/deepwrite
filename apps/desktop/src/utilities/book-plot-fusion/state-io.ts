import { lstat, realpath } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import {
  BookPlotFusionStateSchema,
  WorkspaceDirectorySettingsSchema,
  type BookPlotFusionState,
  type BookPlotFusionStatePatch,
  type StoryBlockPack
} from "@maomaoxiezuo/contracts";
import { blockIdFor } from "../../extras/agents/plot-fusion/block-identity";
import type { LongWorkspaceService } from "../long-workspace-service";
import { readNoFollowFile, serializeJson } from "../long-project-store/io";
import {
  projectTransactionContentSha256,
  type ProjectTransactionFileOperation
} from "../project-transaction";

export const BOOK_PLOT_FUSION_STATE_FILE = "plot-fusion.json";
export const MAX_BOOK_PLOT_FUSION_STATE_BYTES = 16 * 1024 * 1024;
const WORKSPACE_DIRECTORY_FILE = "config/workspace-directory.json";

export type LegacyRewriteSource = NonNullable<
  Parameters<
    Parameters<LongWorkspaceService["store"]["transactManaged"]>[1]
  >[0]["index"]["rewriteSource"]
>;

export interface BookPlotFusionStateRead {
  state: BookPlotFusionState;
  content: string | null;
  migrated: boolean;
}

export function parseBookPlotFusionState(content: string): BookPlotFusionState {
  let raw: unknown;
  try {
    raw = JSON.parse(content) as unknown;
  } catch {
    throw new Error("作品融梗状态不是有效 JSON。");
  }
  return BookPlotFusionStateSchema.parse(raw);
}

export function bookPlotFusionStateOperation(
  state: BookPlotFusionState,
  content: string | null
): ProjectTransactionFileOperation {
  const serialized = serializeJson(state);
  if (
    Buffer.byteLength(serialized, "utf8") > MAX_BOOK_PLOT_FUSION_STATE_BYTES
  ) {
    throw new Error("作品融梗状态超过大小限制。");
  }
  return {
    path: BOOK_PLOT_FUSION_STATE_FILE,
    content: serialized,
    expectedSha256:
      content === null ? null : projectTransactionContentSha256(content)
  };
}

export function bookPlotFusionPatchRecord(
  patch: BookPlotFusionStatePatch
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...patch };
  if (next.legacySourceSessionId === null) delete next.legacySourceSessionId;
  if (next.migratedFromRewriteSourceAt === null) {
    delete next.migratedFromRewriteSourceAt;
  }
  return next;
}

function packToState(
  pack: StoryBlockPack,
  rewriteSource: LegacyRewriteSource,
  now: string
): BookPlotFusionState {
  const blocks: BookPlotFusionState["blocks"] = {};
  const tree: BookPlotFusionState["tree"] = [];
  const ordered = [...pack.blocks].sort((a, b) => a.order - b.order);
  for (const [index, block] of ordered.entries()) {
    const sourceRef = {
      kind: "story_block_pack" as const,
      packId: pack.packId,
      packRevision: pack.revision,
      blockId: block.blockId,
      blockRevision: block.revision,
      packTitle: pack.title,
      chapterLabel: block.chapterLabel,
      scopeKind: block.scopeKind,
      ranges: block.ranges.map(
        ({ chapterId, startCodePoint, endCodePoint, sha256 }) => ({
          chapterId,
          startCodePoint,
          endCodePoint,
          sha256
        })
      )
    };
    const fusionBlock = {
      blockId: blockIdFor(sourceRef),
      sourceRef,
      title: block.title,
      summary: block.summary,
      charCount: block.charCount,
      estimatedTokens: block.estimatedTokens,
      meta: block.meta
    };
    blocks[fusionBlock.blockId] = fusionBlock;
    const status = rewriteSource.blockStatuses[block.blockId];
    tree.push({
      nodeId: `rewrite_${fusionBlock.blockId}`,
      blockId: fusionBlock.blockId,
      parentId: null,
      order: index,
      relation: "reference",
      enabled: status !== "skipped",
      rawTextOverride: "inherit",
      styleAnchor: false,
      instruction: rewriteSource.blockNotes[block.blockId] ?? "",
      targetLinks: []
    });
  }
  return BookPlotFusionStateSchema.parse({
    version: 1,
    revision: 0,
    includeRawText: true,
    cacheRetention: "long",
    blocks,
    tree,
    migratedFromRewriteSourceAt: now,
    updatedAt: now
  });
}

export async function readSelectedFusionWorkspaceDirectory(
  userDataPath: string
): Promise<string> {
  const settingsPath = join(userDataPath, WORKSPACE_DIRECTORY_FILE);
  let raw: unknown;
  try {
    raw = JSON.parse(
      (
        await readNoFollowFile(
          settingsPath,
          16 * 1024,
          "工作目录设置",
          userDataPath
        )
      ).bytes.toString("utf8")
    ) as unknown;
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      "code" in error &&
      (error as NodeJS.ErrnoException).code === "ENOENT"
    ) {
      throw new Error("请先选择工作目录，再迁移旧长篇融梗来源。");
    }
    throw error;
  }
  const settings = WorkspaceDirectorySettingsSchema.parse(
    raw && typeof raw === "object" && !Array.isArray(raw) && "path" in raw
      ? { path: (raw as { path: unknown }).path }
      : { path: null }
  );
  if (!settings.path)
    throw new Error("请先选择工作目录，再迁移旧长篇融梗来源。");
  const info = await lstat(settings.path);
  if (info.isSymbolicLink() || !info.isDirectory()) {
    throw new Error("已选工作目录不再是安全的本地文件夹，旧融梗来源未迁移。");
  }
  const canonical = await realpath(settings.path);
  const workspaceRelative = relative(settings.path, canonical);
  if (
    workspaceRelative &&
    (workspaceRelative === ".." || workspaceRelative.startsWith(`..${sep}`))
  ) {
    throw new Error("工作目录路径解析越界，旧融梗来源未迁移。");
  }
  return canonical;
}

export async function migrateRewriteSourceState(
  userDataPath: string,
  rewriteSource: LegacyRewriteSource,
  now: string
): Promise<BookPlotFusionState> {
  const workspaceDirectory =
    await readSelectedFusionWorkspaceDirectory(userDataPath);
  const { StoryBlockLibraryStore } =
    await import("../story-block-library/store");
  const pack = await new StoryBlockLibraryStore(workspaceDirectory).readPack(
    rewriteSource.packId
  );
  if (pack.title !== rewriteSource.packTitle) {
    throw new Error("旧长篇融梗来源标题与当前剧情块集不一致，未迁移任何数据。");
  }
  const blockIds = new Set(pack.blocks.map(({ blockId }) => blockId));
  const staleIds = [
    ...Object.keys(rewriteSource.blockStatuses),
    ...Object.keys(rewriteSource.blockNotes)
  ].filter((blockId) => !blockIds.has(blockId));
  if (staleIds.length) {
    throw new Error(
      "旧长篇融梗备注引用了已删除的剧情块；请先恢复原剧情块集，未迁移任何数据。"
    );
  }
  return packToState(pack, rewriteSource, now);
}

export async function planBookPlotFusionTargetLinkPrunes(
  projectDirectory: string,
  targets: readonly {
    kind: BookPlotFusionState["tree"][number]["targetLinks"][number]["kind"];
    targetId: string;
  }[],
  now: string
): Promise<ProjectTransactionFileOperation[]> {
  if (targets.length === 0) return [];
  let content: string;
  try {
    content = (
      await readNoFollowFile(
        join(projectDirectory, BOOK_PLOT_FUSION_STATE_FILE),
        MAX_BOOK_PLOT_FUSION_STATE_BYTES,
        "作品融梗状态",
        projectDirectory
      )
    ).bytes.toString("utf8");
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      "code" in error &&
      (error as NodeJS.ErrnoException).code === "ENOENT"
    ) {
      return [];
    }
    throw error;
  }
  const current = parseBookPlotFusionState(content);
  const removed = new Set(
    targets.map(({ kind, targetId }) => `${kind}\u0000${targetId}`)
  );
  const tree = current.tree.map((node) => ({
    ...node,
    targetLinks: node.targetLinks.filter(
      (link) => !removed.has(`${link.kind}\u0000${link.targetId}`)
    )
  }));
  const changed = tree.some(
    (node, index) =>
      node.targetLinks.length !== current.tree[index]!.targetLinks.length
  );
  if (!changed) return [];
  const next = BookPlotFusionStateSchema.parse({
    ...current,
    revision: current.revision + 1,
    tree,
    updatedAt: now
  });
  return [bookPlotFusionStateOperation(next, content)];
}
