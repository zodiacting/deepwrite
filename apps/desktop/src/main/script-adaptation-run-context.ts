import {
  CatalogIndexSnapshotSchema,
  createEnvelope,
  type CommandEnvelope,
  type CommandResult,
  type ScriptAdaptationSource,
  type WorkspaceRuntimeContext
} from "@maomaoxiezuo/contracts";
import { createId } from "@maomaoxiezuo/shared";

/** Resolve the saved association in Core; Renderer cannot grant source access. */
export async function prepareScriptAdaptationSource(
  workspace: WorkspaceRuntimeContext | undefined,
  request: (command: CommandEnvelope) => Promise<CommandResult>
): Promise<ScriptAdaptationSource | undefined> {
  const id = workspace?.scriptWorkspace?.id;
  if (!id) return undefined;
  const result = await request(
    createEnvelope("catalog.index", {}, { id: createId("adaptation-source") })
  );
  if (result.status === "rejected") throw new Error(result.error.message);
  const book = CatalogIndexSnapshotSchema.parse(result.payload).books.find(
    (candidate) => candidate.id === id && candidate.bookType === "script"
  );
  return book?.bookType === "script" ? book.adaptationSource : undefined;
}
