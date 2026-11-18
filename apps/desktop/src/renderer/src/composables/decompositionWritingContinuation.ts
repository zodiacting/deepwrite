import { ref } from "vue";
import { createScopedTranslator } from "../i18n";
import type {
  MaomaoxiezuoApi,
  DecompositionWritingSource,
  TransformationSource,
  TransformationKind,
  TransformationTarget
} from "@maomaoxiezuo/contracts";

const t = createScopedTranslator("workspace.scriptAdaptation");
function sameSource(a: TransformationSource, b: TransformationSource): boolean {
  if (a.kind === "decomposition" && b.kind === a.kind)
    return a.jobId === b.jobId;
  if (a.kind === "long" && b.kind === a.kind) return a.bookId === b.bookId;
  return false;
}
export const writingContinuationPending = ref(false);
export type WritingContinuationRequest =
  | { source: TransformationSource; kind?: TransformationKind }
  | { jobId: string };

/** All decomposition/transformation entry points converge on the existing conversation workspace. */
export function createDecompositionWritingContinuation(ports: {
  api():
    | Pick<MaomaoxiezuoApi, "longBookDecomposition" | "longBookTransformation">
    | undefined;
  openOriginal(bookId: string): Promise<boolean>;
  openTarget(target: TransformationTarget): Promise<void>;
  adapt(
    bookId: string,
    options: { preferExisting: boolean; planningNotes: string }
  ): Promise<void>;
  decompose(
    source?: Extract<TransformationSource, { kind: "imported" }>,
    kind?: TransformationKind
  ): Promise<void>;
  warn(error: unknown): void;
}) {
  const pending = writingContinuationPending;
  async function start(request: WritingContinuationRequest) {
    if (pending.value) return;
    const api = ports.api();
    if (!api) return;
    pending.value = true;
    try {
      let sourceBookId: string;
      let kind: TransformationKind | undefined;
      let planningNotes = "";
      let preparedSource: DecompositionWritingSource | undefined;
      let savedJobId = "jobId" in request ? request.jobId : undefined;
      if ("source" in request) {
        if (request.source.kind === "imported") {
          await ports.decompose(request.source, request.kind);
          return;
        }
        kind = request.kind;
        if (!kind && request.source.kind === "decomposition") {
          preparedSource = await api.longBookDecomposition.openWritingSource(
            request.source.jobId
          );
          if (preparedSource.writingIntent === "screenplay_adaptation")
            kind = "screenplay_adaptation";
        }
        if (kind) {
          const matches = (await api.longBookTransformation.list()).filter(
            (job) => sameSource(job.source, request.source)
          );
          if (matches.some((job) => job.status === "running"))
            throw new Error(t("stopBatch"));
          savedJobId = matches.find((job) => job.kind === kind)?.id;
        }
      }
      if (savedJobId) {
        const result = await api.longBookTransformation.prepareConversation({
          jobId: savedJobId
        });
        if (result.target) {
          await ports.openTarget(result.target);
          return;
        }
        sourceBookId = result.sourceBookId;
        kind = result.kind;
        planningNotes = result.planningNotes;
      } else if ("source" in request && request.source.kind !== "imported") {
        sourceBookId =
          request.source.kind === "long"
            ? request.source.bookId
            : (
                preparedSource ??
                (await api.longBookDecomposition.openWritingSource(
                  request.source.jobId
                ))
              ).bookId;
      } else return;
      if (kind === "screenplay_adaptation")
        await ports.adapt(sourceBookId, {
          preferExisting: true,
          planningNotes
        });
      else await ports.openOriginal(sourceBookId);
    } catch (error) {
      ports.warn(error);
    } finally {
      pending.value = false;
    }
  }
  return { pending, start };
}
