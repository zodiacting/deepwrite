import { join } from "node:path";
import {
  BookPlotFusionStateSchema,
  ShortBookGenreSchema,
  ScriptBookGenreSchema,
  type BookPlotFusionBookRef,
  type BookPlotFusionMigrateLegacySessionInput,
  type BookPlotFusionMigratedBookResult,
  type BookPlotFusionState,
  type BookPlotFusionUpdateStateInput,
  type CreateScriptBookInput,
  type CreateShortBookInput,
  type PlotFusionSession
} from "@maomaoxiezuo/contracts";
import type { FolderCatalogStore } from "../folder-catalog-store";
import type { LongWorkspaceService } from "../long-workspace-service";
import {
  bookPlotFusionStateOperation,
  readSelectedFusionWorkspaceDirectory
} from "./state-io";

export interface LegacyFusionSessionMigrationDependencies {
  userDataPath: string;
  catalog: FolderCatalogStore;
  longWorkspace: LongWorkspaceService;
  now(): string;
  updateState(
    input: BookPlotFusionUpdateStateInput
  ): Promise<BookPlotFusionState>;
}

function mapGenre(genre: string, kind: "short" | "script"): string {
  if (kind === "short") {
    const parsed = ShortBookGenreSchema.safeParse(genre);
    return parsed.success ? parsed.data : "其他";
  }
  const parsed = ScriptBookGenreSchema.safeParse(genre);
  return parsed.success ? parsed.data : "其他";
}

export async function migrateLegacyFusionSession(
  input: BookPlotFusionMigrateLegacySessionInput,
  session: PlotFusionSession,
  deps: LegacyFusionSessionMigrationDependencies
): Promise<BookPlotFusionMigratedBookResult> {
  if (session.sessionId !== input.sessionId)
    throw new Error("历史融梗会话标识与授权快照不一致。");
  const title = input.title.trim() || session.title;
  const state = BookPlotFusionStateSchema.parse({
    version: 1,
    revision: 0,
    includeRawText: session.includeRawText,
    cacheRetention: session.cacheRetention,
    blocks: session.blocks,
    tree: session.tree.map((node) => ({ ...node, targetLinks: [] })),
    legacyDrafts: session.drafts,
    activeLegacyDraftId: session.activeDraftId,
    legacySourceSessionId: session.sessionId,
    updatedAt: deps.now()
  });
  // Validate the complete archive before creating a destination book so an
  // oversized historical session cannot leave behind an empty partial book.
  bookPlotFusionStateOperation(state, null);
  let book: BookPlotFusionBookRef;
  if (input.projectType === "short") {
    const created = await deps.catalog.createShortBook({
      title,
      genre: mapGenre(input.genre, "short") as CreateShortBookInput["genre"]
    });
    book = { projectType: "short", projectId: created.resource.id };
  } else if (input.projectType === "script") {
    const created = await deps.catalog.createScriptBook({
      title,
      genre: mapGenre(input.genre, "script") as CreateScriptBookInput["genre"]
    });
    book = { projectType: "script", projectId: created.resource.id };
  } else {
    const workspaceDirectory = await readSelectedFusionWorkspaceDirectory(
      deps.userDataPath
    );
    const created = await deps.longWorkspace.create(
      join(workspaceDirectory, "books"),
      { title, genre: input.genre }
    );
    book = { projectType: "long", projectId: created.book.id };
  }
  const saved = await deps.updateState({
    book,
    expectedRevision: 0,
    patch: {
      includeRawText: state.includeRawText,
      cacheRetention: state.cacheRetention,
      blocks: state.blocks,
      tree: state.tree,
      legacyDrafts: state.legacyDrafts,
      activeLegacyDraftId: state.activeLegacyDraftId,
      legacySourceSessionId: state.legacySourceSessionId
    }
  });
  return { book, title, state: saved };
}
