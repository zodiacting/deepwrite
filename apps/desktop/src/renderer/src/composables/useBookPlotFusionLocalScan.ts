import {
  computed,
  inject,
  onBeforeUnmount,
  ref,
  toValue,
  watch,
  type MaybeRefOrGetter
} from "vue";
import type {
  BookPlotFusionBookRef,
  MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts/renderer";
import type { FusionLocalScanSource } from "../features/book-plot-fusion/local-scan";
import { scanFusionText } from "../features/book-plot-fusion/local-scan";
import { onBookPlotFusionStateChanged } from "../features/book-plot-fusion/state-refresh";

const MAX_SCAN_SOURCE_CODE_POINTS = 1_000_000;

function takeCodePoints(text: string, limit: number) {
  let end = 0;
  let count = 0;
  for (const character of text) {
    if (count >= limit) break;
    end += character.length;
    count++;
  }
  return { text: text.slice(0, end), count };
}

function sameBook(left: BookPlotFusionBookRef, right: BookPlotFusionBookRef) {
  return (
    left.projectType === right.projectType && left.projectId === right.projectId
  );
}

export function useBookPlotFusionLocalScan(
  bookSource: MaybeRefOrGetter<BookPlotFusionBookRef | null>,
  nodeIdsSource?: MaybeRefOrGetter<readonly string[] | undefined>
) {
  const platform = inject<MaomaoxiezuoApi | undefined>(
    "writingPlatform",
    undefined
  );
  const sources = ref<FusionLocalScanSource[]>([]);
  const blockedNames = ref<string[]>([]);
  const loading = ref(false);
  let generation = 0;
  let disposed = false;

  async function load(): Promise<void> {
    const request = ++generation;
    const book = toValue(bookSource);
    const api = platform?.bookPlotFusion;
    sources.value = [];
    blockedNames.value = [];
    if (!book || !api) {
      loading.value = false;
      return;
    }
    loading.value = true;
    try {
      const state = await api.getState({ book });
      if (disposed || request !== generation) return;
      blockedNames.value = state.blockedNames;
      const requestedNodeIds = nodeIdsSource
        ? toValue(nodeIdsSource)
        : undefined;
      const enabledNodeIds = state.tree
        .filter(
          (node) =>
            node.enabled &&
            (requestedNodeIds === undefined ||
              requestedNodeIds.includes(node.nodeId))
        )
        .map((node) => node.nodeId);
      const blockIds = [
        ...new Set(
          state.tree
            .filter((node) => enabledNodeIds.includes(node.nodeId))
            .map((node) => node.blockId)
        )
      ];
      const loaded: FusionLocalScanSource[] = [];
      let remaining = MAX_SCAN_SOURCE_CODE_POINTS;
      for (const blockId of blockIds) {
        if (remaining <= 0) break;
        const block = state.blocks[blockId];
        if (!block) continue;
        const preview = await api.previewBlock({
          sourceRef: block.sourceRef,
          title: block.title,
          summary: block.summary
        });
        if (disposed || request !== generation) return;
        const excerpt = takeCodePoints(preview.text, remaining);
        const text = excerpt.text;
        remaining -= excerpt.count;
        loaded.push({
          sourceId: blockId,
          bookTitle:
            block.sourceRef.kind === "long"
              ? block.sourceRef.bookTitle
              : block.sourceRef.kind === "reference"
                ? block.sourceRef.bookTitle
                : block.sourceRef.kind === "saved"
                  ? block.sourceRef.sourceName
                  : block.sourceRef.kind === "decomposition"
                    ? block.sourceRef.jobName
                    : block.sourceRef.kind === "story_block_pack"
                      ? block.sourceRef.packTitle
                      : block.sourceRef.title,
          chapterLabel: block.sourceRef.chapterLabel,
          text,
          characterNames: block.meta?.characters ?? []
        });
      }
      if (!disposed && request === generation) sources.value = loaded;
    } catch {
      if (!disposed && request === generation) {
        sources.value = [];
        blockedNames.value = [];
      }
    } finally {
      if (!disposed && request === generation) loading.value = false;
    }
  }

  const stopBookWatch = watch(
    () => {
      const book = toValue(bookSource);
      const nodeIds = nodeIdsSource ? toValue(nodeIdsSource) : undefined;
      return `${book?.projectType ?? ""}:${book?.projectId ?? ""}:${nodeIds?.join(",") ?? "*"}`;
    },
    () => void load(),
    { immediate: true }
  );
  const stopStateWatch = onBookPlotFusionStateChanged((book) => {
    const current = toValue(bookSource);
    if (current && sameBook(book, current)) void load();
  });
  onBeforeUnmount(() => {
    disposed = true;
    generation++;
    stopBookWatch();
    stopStateWatch();
  });

  function scan(text: string) {
    return scanFusionText(text, sources.value, blockedNames.value);
  }

  return {
    sources,
    blockedNames,
    loading,
    ready: computed(() => !loading.value && sources.value.length > 0),
    scan
  };
}
