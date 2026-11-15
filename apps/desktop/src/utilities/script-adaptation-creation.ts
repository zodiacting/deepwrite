import type { CreateScriptBookInput } from "@maomaoxiezuo/contracts";
import type { LongWorkspaceService } from "./long-workspace-service";

/** Validate the source before Core creates any destination files. */
export async function prepareScriptAdaptationCreation(
  input: CreateScriptBookInput,
  longs: Pick<LongWorkspaceService, "getWorkspaceIndex">
): Promise<CreateScriptBookInput> {
  if (!input.adaptation) return input;
  const result = await longs.getWorkspaceIndex({
    bookId: input.adaptation.source.bookId
  });
  if (!result.metadata) throw new Error("改编原书不可用，请重新打开原长篇。");
  return {
    ...input,
    adaptation: {
      ...input.adaptation,
      source: { ...input.adaptation.source, title: result.metadata.title }
    }
  };
}
