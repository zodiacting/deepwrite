import {
  computed,
  ref,
  type ComputedRef,
  type Ref,
  type ShallowRef
} from "vue";
import type { PlotFusionBlock } from "@maomaoxiezuo/contracts/renderer";
import type { PopupSelectOption } from "../../types/popupSelect";

import type { ShelfSource } from "./source-import";

const SOURCE_KINDS: readonly ShelfSource["kind"][] = [
  "reference",
  "story_block_pack",
  "saved",
  "decomposition",
  "long",
  "script",
  "shelf"
];

export function createPlotFusionSourcePresentation(input: {
  sources: ShallowRef<ShelfSource[]>;
  selectedSource: ShallowRef<ShelfSource | null>;
  directBlocks: ComputedRef<PlotFusionBlock[]>;
  search: Ref<string>;
  kind: Ref<string>;
  existingBlockIds: () => readonly string[];
  allSourcesLabel: string;
  sourceKindLabels: Record<ShelfSource["kind"], string>;
}) {
  const sourceKindLabel = (sourceKind: ShelfSource["kind"]) =>
    input.sourceKindLabels[sourceKind];

  const kinds = computed<PopupSelectOption[]>(() => [
    { value: "all", label: input.allSourcesLabel },
    ...SOURCE_KINDS.filter(
      (kind) =>
        kind !== "script" ||
        input.sources.value.some((s) => s.kind === kind) ||
        input.kind.value === kind
    ).map((sourceKind) => ({
      value: sourceKind,
      label: sourceKindLabel(sourceKind)
    }))
  ]);
  const filteredSources = computed(() =>
    input.sources.value.filter(
      (source) =>
        (input.kind.value === "all" || source.kind === input.kind.value) &&
        source.title
          .toLocaleLowerCase()
          .includes(input.search.value.trim().toLocaleLowerCase())
    )
  );
  const existingIds = computed(() => new Set(input.existingBlockIds()));
  const query = ref("");
  const filter = ref<"all" | "unused" | "used">("all");
  const visibleBlocks = computed(() => {
    const text = query.value.trim().toLocaleLowerCase();
    return input.directBlocks.value.filter((block) => {
      if (
        filter.value !== "all" &&
        existingIds.value.has(block.blockId) !== (filter.value === "used")
      )
        return false;
      return (
        !text ||
        block.title.toLocaleLowerCase().includes(text) ||
        block.summary.toLocaleLowerCase().includes(text)
      );
    });
  });
  const rangeSupported = computed(
    () =>
      input.selectedSource.value?.kind === "reference" ||
      input.selectedSource.value?.kind === "long" ||
      input.selectedSource.value?.kind === "script" ||
      input.selectedSource.value?.kind === "saved"
  );

  return {
    kinds,
    filteredSources,
    visibleBlocks,
    query,
    filter,
    existingIds,
    rangeSupported,
    sourceKindLabel
  };
}
