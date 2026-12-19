import { CONVERSATION_EXPORT_CHUNK_BYTES } from "@maomaoxiezuo/contracts/renderer";
import type {
  ConversationExportApi,
  FusionLibraryScope,
  FusionLibrarySnapshot
} from "@maomaoxiezuo/contracts/renderer";

export async function exportFusionLibrary(
  api: ConversationExportApi,
  snapshot: FusionLibrarySnapshot,
  scope: FusionLibraryScope,
  bookId: string,
  en: boolean
): Promise<{ bytes: number } | undefined> {
  const notes =
    scope === "personal" ? snapshot.personal : (snapshot.books[bookId] ?? []);
  if (!notes.length) throw new Error("empty");
  const text = `${JSON.stringify(
    { format: "maomaoxiezuo.fusion-library", version: 1, scope, notes },
    null,
    2
  )}\n`;
  return exportFusionChunks(
    api,
    [text],
    en
      ? `creative-collection-${scope}.json`
      : `创意收藏-${scope === "personal" ? "个人" : "本书"}.json`
  );
}
export async function exportFusionChunks(
  api: ConversationExportApi,
  chunks: Iterable<string>,
  suggestedName: string
) {
  const start = await api.begin({ nonce: crypto.randomUUID(), suggestedName });
  if (start.canceled) return;
  try {
    let seq = 0;
    for (const text of chunks) {
      if (
        new TextEncoder().encode(text).byteLength >
        CONVERSATION_EXPORT_CHUNK_BYTES
      )
        throw new Error("oversize");
      const progress = await api.append({ token: start.token, seq, text });
      if (progress.nextSeq !== seq + 1) throw new Error("sequence");
      seq++;
    }
    const result = await api.finish({ token: start.token, seq });
    return { bytes: result.bytes };
  } catch (error) {
    await api.cancel({ token: start.token }).catch(() => undefined);
    throw error;
  }
}
