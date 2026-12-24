import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import type {
  PlotFusionBlock,
  PlotFusionRequest,
  PlotFusionResponse
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";
import { uiMessage } from "../../ui-feedback";
import { createPlotFusionSourcePresentation } from "./source-presentation";
import { useSourceDrawerFocus } from "./useSourceDrawerFocus";
import { chapterRangePreviewRequest } from "./source-import";
import type { FusionBook } from "./types";

type Source = PlotFusionResponse<"listSources">[number];
type Catalog = PlotFusionResponse<"listChapters">;
export interface ShelfProps {
  book: FusionBook;
  collapsed: boolean;
  existingBlockIds: readonly string[];
  addBlocks: (blocks: readonly PlotFusionBlock[]) => Promise<boolean>;
}
const t = createScopedTranslator("components.bookPlotFusion");
export function usePlotFusionSourceShelf(props: ShelfProps) {
  const api = window.maomaoxiezuo?.bookPlotFusion;
  const sources = shallowRef<Source[]>([]);
  const selectedSource = shallowRef<Source | null>(null);
  const catalog = shallowRef<Catalog | null>(null);
  const directBlocks = computed(() => catalog.value?.blocks ?? []);
  const search = ref("");
  const kind = ref("all");
  const busy = ref(false);
  const open = ref(false);
  const closeButton = ref<HTMLButtonElement | null>(null);
  const chapterIds = ref<string[]>([]);
  const selected = ref<string[]>([]);
  const preview = shallowRef<{
    block: PlotFusionBlock | null;
    text: string;
  } | null>(null);
  const reading = ref(false);
  let sourceRequest = 0;
  let previewRequest = 0;
  const presentation = createPlotFusionSourcePresentation({
    sources,
    selectedSource,
    directBlocks,
    search,
    kind,
    existingBlockIds: () => props.existingBlockIds,
    allSourcesLabel: t("allSources"),
    sourceKindLabels: {
      reference: t("sourceKind_reference"),
      story_block_pack: t("sourceKind_story_block_pack"),
      saved: t("sourceKind_saved"),
      decomposition: t("sourceKind_decomposition"),
      long: t("sourceKind_long"),
      shelf: t("sourceKind_shelf")
    }
  });
  const batch = computed(() =>
    directBlocks.value.filter(
      (b) =>
        selected.value.includes(b.blockId) &&
        !presentation.existingIds.value.has(b.blockId)
    )
  );
  useSourceDrawerFocus(open, closeButton, () => (open.value = false));
  watch(
    () => props.collapsed,
    () => (open.value = false)
  );
  watch(presentation.existingIds, (ids) => {
    selected.value = selected.value.filter((id) => !ids.has(id));
  });
  function closePreview() {
    previewRequest++;
    preview.value = null;
    reading.value = false;
  }
  async function choose(source: Source, automatic = false) {
    if (!api) return;
    const request = ++sourceRequest;
    if (!automatic) open.value = false;
    selectedSource.value = source;
    catalog.value = null;
    selected.value = [];
    chapterIds.value = [];
    presentation.filter.value = "all";
    presentation.query.value = "";
    closePreview();
    busy.value = true;
    try {
      const result: Catalog =
        source.kind === "decomposition"
          ? {
              chapters: [],
              blocks: await api.listDecompositionBlocks({ jobId: source.id })
            }
          : await api.listChapters(
              source.kind === "reference"
                ? {
                    kind: "reference",
                    catalogBookId: source.catalogBookId ?? source.id,
                    editionId: source.editionId ?? ""
                  }
                : source.kind === "long"
                  ? { kind: "long", bookId: source.id }
                  : source.kind === "story_block_pack"
                    ? { kind: "story_block_pack", packId: source.id }
                    : source.kind === "saved"
                      ? { kind: "saved", sourceId: source.id }
                      : { kind: "shelf", workId: source.id }
            );
      if (request === sourceRequest) catalog.value = result;
    } catch {
      if (request === sourceRequest && !automatic)
        uiMessage.error(t("sourceFailed"));
    } finally {
      if (request === sourceRequest) busy.value = false;
    }
  }
  async function loadSources() {
    if (!api?.listSources || busy.value) return;
    const request = ++sourceRequest;
    busy.value = true;
    try {
      const list = await api.listSources({
        ...(props.book.projectType === "long"
          ? { excludeLongBookId: props.book.projectId }
          : {})
      });
      if (sourceRequest !== request) return;
      sources.value = list;
      const priority = (s: Source) =>
        Number(s.kind === "long" || s.kind === "saved");
      let fallback: { source: Source; catalog: Catalog } | undefined;
      for (const source of [...list].sort(
        (a, b) => priority(a) - priority(b)
      )) {
        if (fallback && priority(source)) break;
        const expected = sourceRequest + 1;
        await choose(source, true);
        if (expected !== sourceRequest || directBlocks.value.length) return;
        if (catalog.value?.chapters.length && presentation.rangeSupported.value)
          fallback ??= { source, catalog: catalog.value };
      }
      if (fallback) {
        selectedSource.value = fallback.source;
        catalog.value = fallback.catalog;
      } else if (list.length && !catalog.value)
        uiMessage.error(t("sourceFailed"));
    } catch {
      if (request === sourceRequest) uiMessage.error(t("sourceFailed"));
    } finally {
      if (request === sourceRequest) busy.value = false;
    }
  }
  async function read(
    input: PlotFusionRequest<"previewBlock">,
    original?: PlotFusionBlock,
    add = false
  ) {
    if (!api) return;
    const request = ++previewRequest;
    reading.value = true;
    preview.value = add ? null : { block: original ?? null, text: "" };
    try {
      const { block, text } = await api.previewBlock(input);
      if (request !== previewRequest) return;
      if (!add) preview.value = { block: original ?? block, text };
      else if ((await props.addBlocks([block])) && request === previewRequest)
        chapterIds.value = [];
    } catch {
      if (request === previewRequest) {
        closePreview();
        uiMessage.error(t("sourceFailed"));
      }
    } finally {
      if (request === previewRequest) reading.value = false;
    }
  }
  function previewBlock(block: PlotFusionBlock) {
    const { sourceRef, title, summary } = block;
    return read({ sourceRef, title, summary }, block);
  }
  function readChapters(add = false) {
    if (!catalog.value || !selectedSource.value) return;
    try {
      const input = chapterRangePreviewRequest(
        selectedSource.value,
        catalog.value,
        chapterIds.value
      );
      if (input) void read(input, undefined, add);
      else uiMessage.info(t("rangeUnavailable"));
    } catch (error) {
      uiMessage.error(
        error instanceof Error ? error.message : t("sourceFailed")
      );
    }
  }
  watch(chapterIds, closePreview);
  void loadSources();
  onBeforeUnmount(() => {
    sourceRequest++;
    previewRequest++;
  });
  return {
    t,
    ...presentation,
    sources,
    selectedSource,
    catalog,
    directBlocks,
    search,
    kind,
    busy,
    open,
    closeButton,
    chapterIds,
    selected,
    batch,
    preview,
    reading,
    closePreview,
    loadSources,
    choose,
    previewBlock,
    readChapters
  };
}
