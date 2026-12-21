import { resolveEffectivePlotNodeIds } from "@maomaoxiezuo/contracts/renderer";
import {
  computed,
  onScopeDispose,
  shallowRef,
  watch,
  type ComputedRef,
  type ShallowRef
} from "vue";
import type {
  MaomaoxiezuoApi,
  PlotFusionPrefetchStatus,
  PlotFusionReferenceSourceRef,
  PlotFusionRequest,
  PlotFusionSession
} from "@maomaoxiezuo/contracts/renderer";
import { report } from "./usePlotFusionRun";
import type { TreePlacement } from "./plotFusionTree";

type MissingChapter = PlotFusionPrefetchStatus["missingChapters"][number];

export function usePlotFusionReferences(
  api: MaomaoxiezuoApi,
  session: ShallowRef<PlotFusionSession | undefined>,
  locked: ComputedRef<boolean>,
  addToTree: (
    input: PlotFusionRequest<"previewBlock">,
    placement?: TreePlacement
  ) => void
) {
  const referencePrefetch = shallowRef<PlotFusionPrefetchStatus>();
  const referencePrefetching = shallowRef(false);
  let ticket = 0;
  const selected = computed<PlotFusionReferenceSourceRef[]>(() => {
    const current = session.value;
    if (!current) return [];
    const effective = resolveEffectivePlotNodeIds(current.tree);
    return current.tree.flatMap((node) => {
      const block = current.blocks[node.blockId];
      return effective.has(node.nodeId) &&
        (node.rawTextOverride === "force_on" ||
          (node.rawTextOverride === "inherit" && current.includeRawText)) &&
        block?.sourceRef.kind === "reference"
        ? [block.sourceRef]
        : [];
    });
  });

  async function prefetchReferences(
    blocks: readonly PlotFusionReferenceSourceRef[] = selected.value
  ) {
    const requestTicket = ++ticket;
    const unique = new Map<string, PlotFusionReferenceSourceRef>();
    for (const block of blocks) {
      for (const range of block.ranges) {
        const key = `${block.catalogBookId}:${block.editionId}:${range.chapterId}`;
        if (!unique.has(key)) unique.set(key, { ...block, ranges: [range] });
      }
    }
    const chapters = [...unique.values()];
    if (!chapters.length || !api.plotFusion) {
      referencePrefetch.value = undefined;
      referencePrefetching.value = false;
      return;
    }
    referencePrefetching.value = true;
    referencePrefetch.value = {
      readyChapters: 0,
      totalChapters: chapters.length,
      missingChapters: []
    };
    let readyChapters = 0;
    const missingChapters: PlotFusionPrefetchStatus["missingChapters"] = [];
    try {
      // The Main service limits active object downloads to four. Small API
      // batches let the Renderer report partial readiness instead of a spinner.
      for (let offset = 0; offset < chapters.length; offset += 4) {
        const result = await api.plotFusion.prefetchReferenceBlocks({
          blocks: chapters.slice(offset, offset + 4)
        });
        if (requestTicket !== ticket) return;
        readyChapters += result.readyChapters;
        missingChapters.push(...result.missingChapters);
        referencePrefetch.value = {
          readyChapters,
          totalChapters: chapters.length,
          missingChapters: [...missingChapters]
        };
      }
    } catch (error) {
      if (requestTicket === ticket) report(error);
    } finally {
      if (requestTicket === ticket) referencePrefetching.value = false;
    }
  }
  function add(
    input: PlotFusionRequest<"previewBlock">,
    placement?: TreePlacement
  ) {
    if (!locked.value) addToTree(input, placement);
  }
  function retryReferencePrefetch() {
    return prefetchReferences();
  }
  async function retryReferenceChapter(missing: MissingChapter) {
    const status = referencePrefetch.value;
    const source = selected.value.find(
      (block) =>
        block.catalogBookId === missing.catalogBookId &&
        block.editionId === missing.editionId &&
        block.ranges.some((range) => range.chapterId === missing.chapterId)
    );
    const range = source?.ranges.find(
      (item) => item.chapterId === missing.chapterId
    );
    if (!status || !source || !range || !api.plotFusion) return;
    const requestTicket = ++ticket;
    referencePrefetching.value = true;
    try {
      const result = await api.plotFusion.prefetchReferenceBlocks({
        blocks: [{ ...source, ranges: [range] }]
      });
      if (requestTicket !== ticket) return;
      const sameChapter = (item: MissingChapter) =>
        item.catalogBookId === missing.catalogBookId &&
        item.editionId === missing.editionId &&
        item.chapterId === missing.chapterId;
      referencePrefetch.value = {
        readyChapters: Math.min(
          status.totalChapters,
          status.readyChapters + result.readyChapters
        ),
        totalChapters: status.totalChapters,
        missingChapters: [
          ...status.missingChapters.filter((item) => !sameChapter(item)),
          ...result.missingChapters
        ]
      };
    } catch (error) {
      if (requestTicket === ticket) report(error);
    } finally {
      if (requestTicket === ticket) referencePrefetching.value = false;
    }
  }
  watch(
    () => JSON.stringify(selected.value),
    () => void prefetchReferences(),
    { immediate: true }
  );
  onScopeDispose(() => {
    ticket += 1;
  });
  return {
    add,
    referencePrefetch,
    referencePrefetching,
    retryReferencePrefetch,
    retryReferenceChapter
  };
}
