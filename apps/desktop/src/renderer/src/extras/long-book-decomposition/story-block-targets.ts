import { shallowRef, watch, type Ref } from "vue";
import type {
  DecompositionSourceConfirmation,
  StoryBlockPackSummary
} from "@maomaoxiezuo/contracts/renderer";

type Range = DecompositionSourceConfirmation["range"];

export function useDecompositionStoryBlockTargets(options: {
  enabled(): boolean;
  confirmation(): DecompositionSourceConfirmation | null;
  range(): Range;
  selectedId: Ref<string>;
  list(range: Range): Promise<StoryBlockPackSummary[]>;
  onError(): void;
}) {
  const packs = shallowRef<StoryBlockPackSummary[]>([]);
  watch(
    () =>
      [
        options.enabled(),
        options.confirmation(),
        options.range().start,
        options.range().end
      ] as const,
    async ([enabled, confirmed, start, end], _, onCleanup) => {
      if (!enabled) return;
      let active = true;
      onCleanup(() => {
        active = false;
      });
      packs.value = [];
      if (confirmed?.range.start !== start || confirmed.range.end !== end) {
        options.selectedId.value = "";
        return;
      }
      try {
        const matches = await options.list({ start, end });
        if (!active) return;
        packs.value = matches;
        if (!matches.some(({ packId }) => packId === options.selectedId.value))
          options.selectedId.value = "";
      } catch {
        if (active) {
          options.selectedId.value = "";
          options.onError();
        }
      }
    },
    { immediate: true }
  );
  return packs;
}
