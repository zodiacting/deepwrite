import {
  CatalogIndexSnapshotSchema,
  CatalogReadDocumentResultSchema,
  SCRIPT_ADAPTATION_PROGRESS_ID,
  LEGACY_ADAPTATION_PRODUCTION,
  readAdaptationCheckpoint,
  createEnvelope,
  type CommandEnvelope,
  type CommandResult,
  type ScriptAdaptationRunSource,
  type WorkspaceRuntimeContext
} from "@maomaoxiezuo/contracts";
import { createId } from "@maomaoxiezuo/shared";

/** Resolve the saved association in Core; Renderer cannot grant source access. */
export async function prepareScriptAdaptationSource(
  workspace: WorkspaceRuntimeContext | undefined,
  request: (command: CommandEnvelope) => Promise<CommandResult>,
  onProduction?:(value:import("@maomaoxiezuo/contracts").AdaptationProduction)=>void
): Promise<ScriptAdaptationRunSource | undefined> {
  const id = workspace?.scriptWorkspace?.id;
  if (!id) return undefined;
  const result = await request(
    createEnvelope("catalog.index", {}, { id: createId("adaptation-source") })
  );
  if (result.status === "rejected") throw new Error(result.error.message);
  const book = CatalogIndexSnapshotSchema.parse(result.payload).books.find(
    (candidate) => candidate.id === id && candidate.bookType === "script"
  );
  if(book?.bookType!=="script")return undefined;
  const source=book.adaptationSource?{...book.adaptationSource,production:LEGACY_ADAPTATION_PRODUCTION}:undefined;
  if(source?!source.preparedAt:!book.documents.some(d=>d.id===SCRIPT_ADAPTATION_PROGRESS_ID))return source;
  const documentId = SCRIPT_ADAPTATION_PROGRESS_ID;
  const page = await request(
    createEnvelope(
      "catalog.readDocument",
      { projectId: id, target: "document" as const, documentId },
      { id: createId("adaptation-production") }
    )
  );
  if (page.status === "rejected") throw new Error(page.error.message);
  const saved = CatalogReadDocumentResultSchema.parse(page.payload);
  if (
    saved.target !== "document" ||
    saved.projectId !== id ||
    saved.documentId !== documentId ||
    saved.projectRevision !== book.projectRevision
  )
    throw new Error("改编进度版本发生变化，请刷新后重试。");
  const { production } = readAdaptationCheckpoint(saved.content);
  if(production)onProduction?.(production);
  return source && production ? { ...source, production } : source;
}
