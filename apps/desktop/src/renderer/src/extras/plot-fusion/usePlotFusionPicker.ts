import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch
} from "vue";
import type {
  MaomaoxiezuoApi,
  PlotFusionBlock,
  PlotFusionRequest,
  PlotFusionResponse,
  PlotFusionSliceItem
} from "@maomaoxiezuo/contracts/renderer";
import {
  plotFusionChapterRequest,
  plotFusionPasteRequest
} from "./plotFusionPickerRequest";
import { t } from "./messages";
import { report } from "./usePlotFusionRun";
import type { FusionController } from "./usePlotFusionSession";

export const kinds = [
  "saved",
  "decomposition",
  "long",
  "shelf",
  "reference",
  "story_block_pack",
  "paste"
] as const;
type Source = PlotFusionResponse<"listSources">[number];
type Chapters = PlotFusionResponse<"listChapters">;
export type StoryBlockPackLaunch = {
  packId: string;
  packRevision?: number;
  blockIds?: string[];
  token: number;
};
type Preview = PlotFusionRequest<"previewBlock">;
export function usePlotFusionPicker(
  api: MaomaoxiezuoApi,
  state: FusionController,
  initialPack?: () => StoryBlockPackLaunch | undefined
) {
  const bridge = api.plotFusion!;
  const kind = ref<(typeof kinds)[number]>("saved");
  const query = ref("");
  const sources = shallowRef<Source[]>([]);
  const source = shallowRef<Source>();
  const catalog = shallowRef<Chapters>();
  const blocks = shallowRef<PlotFusionBlock[]>([]);
  const slices = shallowRef<PlotFusionSliceItem[]>([]);
  const sliceTruncated = ref(false);
  const sliceRawText = ref("");
  const referenceStatus =
    shallowRef<PlotFusionResponse<"refreshReferenceCatalog">>();
  const start = ref(0),
    end = ref(0);
  const title = ref(""),
    summary = ref(""),
    label = ref(""),
    text = ref("");
  const importing = ref(false),
    loading = ref(false),
    checking = ref(false);
  const filtered = computed(() =>
    sources.value.filter(
      (s) =>
        s.kind === kind.value &&
        s.title.toLowerCase().includes(query.value.trim().toLowerCase())
    )
  );
  const chapters = computed(() => catalog.value?.chapters ?? []);
  let generation = 0,
    listing = 0,
    sliceVersion = 0;
  const reset = () => {
    generation++;
    source.value = undefined;
    catalog.value = undefined;
    blocks.value = [];
    slices.value = [];
    sliceRawText.value = "";
    sliceTruncated.value = false;
    loading.value = false;
    start.value = end.value = 0;
    title.value = summary.value = "";
  };
  onBeforeUnmount(() => {
    generation++;
    listing++;
    sliceVersion++;
  });
  watch(
    kind,
    () => {
      listing++;
      query.value = "";
      reset();
      if (kind.value === "reference") void refresh();
    },
    { flush: "sync" }
  );
  watch(
    [start, end],
    () => {
      title.value = summary.value = "";
      slices.value = [];
      sliceRawText.value = "";
      sliceTruncated.value = false;
      sliceVersion++;
    },
    { flush: "sync" }
  );
  async function select(book: Source) {
    reset();
    source.value = book;
    const ticket = generation;
    loading.value = true;
    const { id, kind } = book;
    try {
      if (kind === "decomposition") {
        const result = await bridge.listDecompositionBlocks({ jobId: id });
        if (ticket === generation) blocks.value = result;
        return;
      }
      const result = await bridge.listChapters(
        kind === "long"
          ? { kind, bookId: id }
          : kind === "saved"
            ? { kind, sourceId: id }
            : kind === "reference"
              ? {
                  kind,
                  catalogBookId: book.catalogBookId!,
                  editionId: book.editionId!
                }
              : kind === "story_block_pack"
                ? { kind, packId: id }
                : { kind: "shelf", workId: id }
      );
      if (ticket !== generation) return;
      catalog.value = result;
      blocks.value = result.blocks ?? [];
      end.value = Math.max(0, Math.min(29, result.chapters.length - 1));
    } catch (error) {
      if (ticket === generation) report(error);
    } finally {
      if (ticket === generation) loading.value = false;
    }
  }
  async function refresh(id?: string, forceCatalog = false) {
    const token = ++listing;
    try {
      if (kind.value === "reference")
        referenceStatus.value = await bridge.refreshReferenceCatalog({
          force: forceCatalog
        });
      const rows = await bridge.listSources();
      if (token !== listing) return;
      sources.value = rows;
      const selected = rows.find(
        (row) => row.kind === kind.value && row.id === (id ?? source.value?.id)
      );
      if (selected) await select(selected);
      else if (source.value) reset();
      return rows;
    } catch (error) {
      if (token === listing) report(error);
    }
  }
  onMounted(() => {
    if (!initialPack?.()) void refresh();
  });
  async function selectPack(packId: string) {
    kind.value = "story_block_pack";
    const rows = await refresh(packId);
    if (!rows || kind.value !== "story_block_pack") return;
    if (
      !rows.some((row) => row.kind === "story_block_pack" && row.id === packId)
    )
      throw new Error(t("packUnavailable"));
    if (source.value?.id === packId && catalog.value)
      return { blocks: blocks.value, revision: catalog.value.revision };
  }
  async function importBook(directory: boolean) {
    if (importing.value) return;
    importing.value = true;
    const token = generation;
    try {
      const reader = api.longBookAnalysis;
      const id =
        !directory && reader.chooseTexts
          ? (await reader.chooseTexts(5))?.[0]
          : (await reader.chooseSource(directory ? "directory" : "txt"))?.id;
      if (id && token === generation) {
        query.value = "";
        await refresh(id);
      }
    } catch (error) {
      report(error);
    } finally {
      importing.value = false;
    }
  }
  async function slice(force = false) {
    const revision = catalog.value?.revision;
    if (!revision || !source.value || checking.value) return;
    const startChapterIndex = start.value,
      endChapterIndex = end.value;
    const key = {
      sourceId: source.value.id,
      revision,
      startChapterIndex,
      endChapterIndex
    };
    const ticket = ++sliceVersion,
      current = generation;
    const active = () => ticket === sliceVersion && current === generation;
    checking.value = true;
    try {
      const cached = force ? null : await bridge.getSlices(key);
      if (!active()) return;
      if (
        cached &&
        cached.sourceId === key.sourceId &&
        cached.revision === revision &&
        cached.startChapterIndex === startChapterIndex &&
        cached.endChapterIndex === endChapterIndex
      ) {
        slices.value = cached.items;
        sliceTruncated.value = !!cached.truncated;
        sliceRawText.value = cached.rawText ?? "";
        return;
      }
      const result = await state.slice({
        ...key,
        startChapterIndex,
        endChapterIndex
      });
      if (result && active()) {
        slices.value = result.items;
        sliceTruncated.value = !!result.truncated;
        sliceRawText.value = result.rawText ?? "";
      }
    } catch (error) {
      if (active()) report(error);
    } finally {
      checking.value = false;
    }
  }
  function request(item?: PlotFusionSliceItem): Preview {
    if (kind.value === "paste")
      return plotFusionPasteRequest(
        title.value,
        summary.value,
        label.value,
        text.value
      );
    return plotFusionChapterRequest({
      book: source.value!,
      data: catalog.value!,
      start: start.value,
      end: end.value,
      title: title.value,
      summary: summary.value,
      item
    });
  }
  return {
    kind,
    query,
    sliceTruncated,
    sliceRawText,
    referenceStatus,
    filtered,
    source,
    blocks,
    slices,
    chapters,
    start,
    end,
    title,
    summary,
    label,
    text,
    loading,
    checking,
    importing,
    refresh,
    refreshReferenceCatalog: (force = true) => refresh(undefined, force),
    select,
    selectPack,
    importBook,
    slice,
    request
  };
}

export type PlotFusionPicker = ReturnType<typeof usePlotFusionPicker>;
