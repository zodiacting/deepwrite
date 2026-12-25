import { computed, ref, shallowRef, watch, type Ref } from "vue";
import type {
  LongBookDecompositionJob,
  ScriptAdaptationSource
} from "@maomaoxiezuo/contracts";

type Book = { id: string; kind: "short" | "long" | "script" };
type Candidate = {
  id: string;
  title: string;
  adaptationSource?: ScriptAdaptationSource | undefined;
};

/** Resolve IDs only when the picker opens. Never open, prepare or mutate a source to discover a link. */
export function useRelatedScreenplays(
  current: Readonly<Ref<Book | undefined>>,
  candidates: () => Candidate[],
  list: () => Promise<LongBookDecompositionJob[]>
) {
  const indirect = shallowRef(new Set<string>());
  const lookingUp = ref(false);
  const lookupFailed = ref(false);
  let request = 0;
  watch(
    () => [current.value?.kind, current.value?.id].join(":"),
    () => {
      request++;
      indirect.value = new Set();
      lookingUp.value = lookupFailed.value = false;
    },
    { flush: "sync" }
  );
  const relatedScripts = computed(() => {
    const book = current.value;
    if (!book || book.kind === "script") return [];
    return candidates().flatMap(({ id, title, adaptationSource: source }) => {
      if (!source) return [];
      const direct = book.kind === "long" && source.bookId === book.id;
      const viaAnalysis = source.storyBlockPackId
        ? indirect.value.has(`pack:${source.storyBlockPackId}`)
        : indirect.value.has(`long:${source.bookId}`);
      return direct || viaAnalysis ? [{ id, title }] : [];
    });
  });
  async function lookup() {
    const book = current.value;
    if (!book || book.kind === "script") return;
    const token = ++request;
    lookupFailed.value = false;
    indirect.value = new Set();
    if (!candidates().some((c) => c.adaptationSource)) {
      lookingUp.value = false;
      return;
    }
    lookingUp.value = true;
    try {
      const jobs = await list();
      if (request !== token) return;
      const ids = new Set<string>();
      for (const job of jobs) {
        if (
          job.status !== "completed" ||
          job.source.origin?.kind !== book.kind ||
          job.source.origin.id !== book.id
        )
          continue;
        if (job.target?.kind === "long") ids.add(`long:${job.target.bookId}`);
        if (job.target?.kind === "story-blocks")
          ids.add(`pack:${job.target.packId}`);
        if (job.storyBlockPackId) ids.add(`pack:${job.storyBlockPackId}`);
      }
      indirect.value = ids;
    } catch {
      if (token === request) lookupFailed.value = true;
    } finally {
      if (token === request) lookingUp.value = false;
    }
  }
  return { lookup, relatedScripts, lookingUp, lookupFailed };
}
