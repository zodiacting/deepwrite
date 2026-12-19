import { t } from "../../i18n";
import type {
  LongWorkspaceFileReference,
  LongWorkspaceOperationBatch
} from "@maomaoxiezuo/contracts";
import type { LongWorkspaceRendererApi } from "../../types/longWorkspace";
import type { AgentConversationController } from "../useAgentConversation";

export async function refreshSavedLongProposal(options: {
  refresh(): Promise<boolean>;
  warn(message: string): void;
}): Promise<void> {
  try {
    // False also means a newer refresh or another book superseded this one.
    // Active refresh failures already report through the workspace coordinator.
    await options.refresh();
  } catch {
    // The write already succeeded. Never relabel or replay it because a read failed.
    options.warn(
      t(
        "workspace.refreshSavedLongProposal.theWorldbuildingFileWasSavedButTheInterfaceCould"
      )
    );
  }
}

interface SavedDocument {
  bookId: string;
  file: LongWorkspaceFileReference;
  content: string;
}
const readers = new Set<(document: SavedDocument) => void>();
export function onLongProposalDocumentRead(
  reader: (document: SavedDocument) => void
): () => void {
  readers.add(reader);
  return () => readers.delete(reader);
}

/** The operation has committed. A failed check must never replay the write. */
export async function verifyLongProposalDocuments(
  api: Pick<LongWorkspaceRendererApi, "readDocument">,
  bookId: string,
  batch: Pick<LongWorkspaceOperationBatch, "documentWrites">,
  conversation: Pick<AgentConversationController, "updateEditProposal">,
  request: { runId: string; proposalId: string },
  warn: (message: string) => void
): Promise<boolean> {
  if (!batch.documentWrites.length) return true;
  try {
    const { readLongDocumentFullContent } =
      await import("../../utils/longWorldbuildingSync");
    for (const write of batch.documentWrites) {
      let snapshot: LongWorkspaceFileReference | undefined;
      const content = await readLongDocumentFullContent(
        async (input) => {
          const page = await api.readDocument(input);
          if (snapshot && snapshot.updatedAt !== page.file.updatedAt)
            throw new Error("Document changed during readback");
          snapshot = page.file;
          return page;
        },
        bookId,
        write.fileId
      );
      if (
        !snapshot ||
        !(write.mode === "append"
          ? content.endsWith(write.content)
          : content === write.content)
      )
        throw new Error("Document differs from proposal");
      for (const read of readers) read({ bookId, file: snapshot, content });
    }
    return true;
  } catch {
    const statusMessage = t("workspace.refreshSavedLongProposal.unverified");
    conversation.updateEditProposal(request.runId, request.proposalId, {
      status: "conflict",
      statusMessage
    });
    warn(statusMessage);
    return false;
  }
}
