import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

export function fusionWidths(
  width: number,
  viewport: number,
  collapsed: boolean,
  shelf?: number,
  tree?: number
) {
  const wide = viewport >= 1440;
  const room = Math.max(0, width - (collapsed ? 6 : 12));
  const preferredChat = wide
    ? 440
    : viewport >= 1120
      ? 340
      : Math.min(340, room * 0.4);
  const budget = Math.max(0, room - preferredChat);
  const defaultTree = wide ? 390 : 340;
  if (collapsed) {
    const available = Math.max(0, room - 38);
    const max = Math.min(520, Math.max(available * 0.44, budget - 38));
    return {
      shelf: 38,
      tree: Math.min(Math.max(300, tree ?? defaultTree + 64), max),
      treeMin: Math.min(300, max),
      treeMax: max,
      shelfMin: 38,
      shelfMax: 38
    };
  }
  // Keep a small adjustment range even if the navigation rail consumes the normal minima.
  const minScale = budget >= 540 ? 1 : budget / 580;
  const shelfMin = Math.floor(240 * minScale),
    treeMin = Math.floor(300 * minScale);
  const shelfWidth = Math.max(shelfMin, shelf ?? (wide ? 290 : 264));
  const treeWidth = Math.max(treeMin, tree ?? defaultTree);
  const extra = Math.max(0, budget - shelfMin - treeMin);
  const scale = Math.min(
    1,
    extra / Math.max(1, shelfWidth + treeWidth - shelfMin - treeMin)
  );
  const fittedShelf = Math.floor(shelfMin + (shelfWidth - shelfMin) * scale);
  const fittedTree = Math.floor(treeMin + (treeWidth - treeMin) * scale);
  return {
    shelf: fittedShelf,
    tree: fittedTree,
    shelfMin,
    treeMin,
    shelfMax: Math.min(380, budget - fittedTree),
    treeMax: Math.min(520, budget - fittedShelf)
  };
}

export function useFusionColumns(
  treeVisit: () => { bookId: string } | undefined,
  editorOpen: () => boolean
) {
  const body = ref<HTMLElement | null>(null);
  const viewport = ref(window.innerWidth);
  const width = ref(viewport.value);
  const narrow = computed(() => viewport.value < 960);
  const collapsed = ref(Boolean(treeVisit()) || narrow.value);
  watch(treeVisit, (visit) => (collapsed.value = !!visit || narrow.value));
  const folded = computed(() => collapsed.value && !editorOpen());
  const shelf = ref<number>();
  const tree = ref<number>();
  const foldedTree = ref<number>();
  const widths = computed(() =>
    fusionWidths(
      width.value,
      viewport.value,
      folded.value,
      shelf.value ?? (editorOpen() ? 350 : undefined),
      folded.value ? foldedTree.value : tree.value
    )
  );
  function resizeShelf(value: number) {
    tree.value = widths.value.tree;
    shelf.value = value;
  }
  function resizeTree(value: number) {
    if (folded.value) foldedTree.value = value;
    else {
      shelf.value = widths.value.shelf;
      tree.value = value;
    }
  }
  let observer: ResizeObserver | undefined;
  function measure() {
    viewport.value = window.innerWidth;
    width.value = body.value?.clientWidth || viewport.value;
  }
  watch(narrow, (value) => {
    if (value || !treeVisit()) collapsed.value = value;
  });
  onMounted(() => {
    measure();
    window.addEventListener("resize", measure);
    if (body.value && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(measure);
      observer.observe(body.value);
    }
  });
  onBeforeUnmount(() => {
    window.removeEventListener("resize", measure);
    observer?.disconnect();
  });
  const grid = computed(() => ({
    gridTemplateColumns: `minmax(0,1fr) 6px ${widths.value.shelf}px ${folded.value ? 0 : 6}px ${widths.value.tree}px`
  }));
  return { body, collapsed, widths, grid, resizeShelf, resizeTree };
}
