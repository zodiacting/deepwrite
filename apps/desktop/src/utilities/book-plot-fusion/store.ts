import { join } from "node:path";
import {
  BookPlotFusionStateSchema,
  BookPlotFusionTargetLinkSchema,
  createDefaultBookPlotFusionState,
  type BookPlotFusionBookRef,
  type BookPlotFusionLinkTargetsInput,
  type BookPlotFusionMigrateLegacySessionAtCoreInput,
  type BookPlotFusionMigratedBookResult,
  type BookPlotFusionState,
  type BookPlotFusionUpdateStateInput
} from "@maomaoxiezuo/contracts";
import { FolderCatalogStore } from "../folder-catalog-store";
import { LongWorkspaceService } from "../long-workspace-service";
import { readNoFollowFile } from "../long-project-store/io";
import {
  BOOK_PLOT_FUSION_STATE_FILE,
  MAX_BOOK_PLOT_FUSION_STATE_BYTES,
  bookPlotFusionPatchRecord,
  bookPlotFusionStateOperation,
  migrateRewriteSourceState,
  parseBookPlotFusionState,
  planBookPlotFusionTargetLinkPrunes,
  type BookPlotFusionStateRead,
  type LegacyRewriteSource
} from "./state-io";
import { migrateLegacyFusionSession } from "./legacy-session-migration";
import { type ProjectTransactionFileOperation } from "../project-transaction";
export type BookPlotFusionTargetKind =
  BookPlotFusionState["tree"][number]["targetLinks"][number]["kind"];

type TransactionCallback<T> = (
  root: string,
  rewriteSource?: LegacyRewriteSource
) => Promise<{ operations: ProjectTransactionFileOperation[]; result: T }>;

export class BookPlotFusionConflictError extends Error {
  readonly expectedRevision: number;
  readonly actualRevision: number;

  constructor(expectedRevision: number, actualRevision: number) {
    super(
      `作品融梗状态已在其他位置更新（期望版本 ${expectedRevision}，当前版本 ${actualRevision}）。`
    );
    this.name = "BookPlotFusionConflictError";
    this.expectedRevision = expectedRevision;
    this.actualRevision = actualRevision;
  }
}

function isMissing(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    (error as NodeJS.ErrnoException).code === "ENOENT"
  );
}

export interface BookPlotFusionStoreOptions {
  userDataPath: string;
  catalog: FolderCatalogStore;
  longWorkspace: LongWorkspaceService;
  now?: () => string;
}

export class BookPlotFusionStore {
  private readonly userDataPath: string;
  private readonly catalog: FolderCatalogStore;
  private readonly longWorkspace: LongWorkspaceService;
  private readonly now: () => string;

  constructor(options: BookPlotFusionStoreOptions) {
    this.userDataPath = options.userDataPath;
    this.catalog = options.catalog;
    this.longWorkspace = options.longWorkspace;
    this.now = options.now ?? (() => new Date().toISOString());
  }

  async getState(book: BookPlotFusionBookRef): Promise<BookPlotFusionState> {
    return await this.runTransaction(book, async (root, rewriteSource) => {
      const read = await this.readState(root, rewriteSource);
      return {
        operations: read.migrated
          ? [bookPlotFusionStateOperation(read.state, read.content)]
          : [],
        result: read.state
      };
    });
  }

  async updateState(
    input: BookPlotFusionUpdateStateInput
  ): Promise<BookPlotFusionState> {
    return await this.runTransaction(
      input.book,
      async (root, rewriteSource) => {
        const current = await this.readState(root, rewriteSource);
        this.assertRevision(input.expectedRevision, current.state.revision);
        if (input.book.projectType === "long" && input.patch.blocks) {
          for (const [blockId, block] of Object.entries(input.patch.blocks)) {
            const prior = current.state.blocks[blockId];
            if (
              block.sourceRef.kind === "long" &&
              block.sourceRef.bookId === input.book.projectId &&
              !(
                prior?.sourceRef.kind === "long" &&
                prior.sourceRef.bookId === input.book.projectId
              )
            )
              throw new Error("不能把当前正在创作的长篇作为自身融梗来源。");
          }
        }
        const next = BookPlotFusionStateSchema.parse({
          ...current.state,
          ...bookPlotFusionPatchRecord(input.patch),
          revision: current.state.revision + 1,
          updatedAt: this.now()
        });
        return {
          operations: [bookPlotFusionStateOperation(next, current.content)],
          result: next
        };
      }
    );
  }

  async linkTargets(
    input: BookPlotFusionLinkTargetsInput
  ): Promise<BookPlotFusionState> {
    return await this.runTransaction(
      input.book,
      async (root, rewriteSource) => {
        const current = await this.readState(root, rewriteSource);
        this.assertRevision(input.expectedRevision, current.state.revision);
        const node = current.state.tree.find(
          ({ nodeId }) => nodeId === input.nodeId
        );
        if (!node) throw new Error("融梗剧情树节点不存在。");
        const links = input.links.map((link) =>
          BookPlotFusionTargetLinkSchema.parse(link)
        );
        const next = BookPlotFusionStateSchema.parse({
          ...current.state,
          revision: current.state.revision + 1,
          updatedAt: this.now(),
          tree: current.state.tree.map((candidate) =>
            candidate.nodeId === input.nodeId
              ? { ...candidate, targetLinks: links }
              : candidate
          )
        });
        return {
          operations: [bookPlotFusionStateOperation(next, current.content)],
          result: next
        };
      }
    );
  }

  async pruneTargetLinks(
    book: BookPlotFusionBookRef,
    kind: BookPlotFusionTargetKind,
    targetId: string
  ): Promise<BookPlotFusionState> {
    return await this.runTransaction(book, async (root, rewriteSource) => {
      const current = await this.readState(root, rewriteSource);
      const tree = current.state.tree.map((node) => ({
        ...node,
        targetLinks: node.targetLinks.filter(
          (link) => !(link.kind === kind && link.targetId === targetId)
        )
      }));
      const changed = tree.some(
        (node, index) =>
          node.targetLinks.length !==
          current.state.tree[index]!.targetLinks.length
      );
      if (!changed) return { operations: [], result: current.state };
      const next = BookPlotFusionStateSchema.parse({
        ...current.state,
        revision: current.state.revision + 1,
        updatedAt: this.now(),
        tree
      });
      return {
        operations: [bookPlotFusionStateOperation(next, current.content)],
        result: next
      };
    });
  }

  async planTargetLinkPrunes(
    projectDirectory: string,
    targets: readonly {
      kind: BookPlotFusionTargetKind;
      targetId: string;
    }[]
  ): Promise<ProjectTransactionFileOperation[]> {
    return await planBookPlotFusionTargetLinkPrunes(
      projectDirectory,
      targets,
      this.now()
    );
  }

  async migrateLegacySession(
    input: BookPlotFusionMigrateLegacySessionAtCoreInput
  ): Promise<BookPlotFusionMigratedBookResult> {
    return await migrateLegacyFusionSession(input, input.legacySession, {
      userDataPath: this.userDataPath,
      catalog: this.catalog,
      longWorkspace: this.longWorkspace,
      now: this.now,
      updateState: (stateInput) => this.updateState(stateInput)
    });
  }

  private assertRevision(expected: number, actual: number): void {
    if (expected !== actual)
      throw new BookPlotFusionConflictError(expected, actual);
  }

  private async readState(
    root: string,
    rewriteSource?: LegacyRewriteSource
  ): Promise<BookPlotFusionStateRead> {
    let content: string;
    try {
      content = (
        await readNoFollowFile(
          join(root, BOOK_PLOT_FUSION_STATE_FILE),
          MAX_BOOK_PLOT_FUSION_STATE_BYTES,
          "作品融梗状态",
          root
        )
      ).bytes.toString("utf8");
      return {
        state: parseBookPlotFusionState(content),
        content,
        migrated: false
      };
    } catch (error: unknown) {
      if (!isMissing(error)) throw error;
    }
    if (rewriteSource) {
      return {
        state: await migrateRewriteSourceState(
          this.userDataPath,
          rewriteSource,
          this.now()
        ),
        content: null,
        migrated: true
      };
    }
    return {
      state: createDefaultBookPlotFusionState(this.now()),
      content: null,
      migrated: false
    };
  }

  private async runTransaction<T>(
    book: BookPlotFusionBookRef,
    callback: TransactionCallback<T>
  ): Promise<T> {
    if (book.projectType === "long") {
      const opened = await this.longWorkspace.catalog.open(book.projectId);
      return await this.longWorkspace.store.transactManaged(
        opened.projectDirectory,
        async (loaded) =>
          await callback(loaded.projectDirectory, loaded.index.rewriteSource)
      );
    }
    return await this.catalog.transactManagedBook(
      book.projectId,
      async (root) => {
        return await callback(root);
      }
    );
  }
}
