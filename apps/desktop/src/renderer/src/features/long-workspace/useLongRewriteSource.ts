import { computed, onScopeDispose, ref, shallowRef, watch } from "vue";
import type {
  LongOpenBookResult,
  LongPreloadApi,
  LongRewriteBlockStatus,
  LongWorkspaceIndexSnapshot,
  StoryBlock,
  StoryBlockLibraryApi,
  StoryBlockPackSummary,
  StoryBlockReadResult
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";
import { uiMessage } from "../../ui-feedback";

const t = createScopedTranslator("components.longWorkspaceModule");

export interface LongRewriteSourceProps {
  book: { id: string } | null;
  workspaceIndex: LongWorkspaceIndexSnapshot | null;
  longApi?:
    | Pick<
        LongPreloadApi,
        "bindRewriteSource" | "unbindRewriteSource" | "updateRewriteBlockState"
      >
    | undefined;
  storyBlockApi?:
    | Pick<StoryBlockLibraryApi, "listPacks" | "getPack" | "readBlockText">
    | undefined;
  launch?: { bookId: string; token: number } | undefined;
}

export function useLongRewriteSource(
  props: LongRewriteSourceProps,
  publish: (index: LongWorkspaceIndexSnapshot) => void
) {
  const bookId = computed(() => props.book?.id);
  const source = computed(() =>
    props.workspaceIndex?.bookId === bookId.value
      ? props.workspaceIndex?.rewriteSource
      : undefined
  );
  const packId = computed(() => source.value?.packId);
  const expanded = ref(false);
  const loading = ref(false);
  const blocks = shallowRef<StoryBlock[]>([]);
  const loaded = ref(false);
  const packs = shallowRef<StoryBlockPackSummary[]>([]);
  const selected = ref(new Set<string>());
  const preview = shallowRef<StoryBlockReadResult>();
  const previewId = ref<string>();
  const query = ref("");
  const filter = ref<"all" | LongRewriteBlockStatus>("all");
  const modal = ref<"bind" | "unbind">();
  const pickedPack = ref("");
  const mutating = ref(false);
  let generation = 0;
  let previewRequest = 0;
  let packRequest = 0;
  let packRevision: number | undefined;

  const statusFor = (id: string) =>
    source.value?.blockStatuses[id] ?? "pending";
  const noteFor = (id: string) => source.value?.blockNotes[id] ?? "";
  const chosen = computed(() =>
    blocks.value.filter(({ blockId }) => selected.value.has(blockId))
  );
  const visibleBlocks = computed(() => {
    const term = query.value.trim().toLowerCase();
    return blocks.value.filter(
      (block) =>
        (filter.value === "all" || filter.value === statusFor(block.blockId)) &&
        [
          block.blockId,
          block.title,
          block.chapterLabel,
          block.summary,
          noteFor(block.blockId),
          ...block.meta.tags,
          ...block.meta.characters
        ].some((value) => value.toLowerCase().includes(term))
    );
  });
  const usedCount = computed(() =>
    loaded.value
      ? blocks.value.filter(({ blockId }) => statusFor(blockId) === "used")
          .length
      : Object.values(source.value?.blockStatuses ?? {}).filter(
          (status) => status === "used"
        ).length
  );
  const total = computed(() =>
    loaded.value
      ? blocks.value.length
      : packs.value.find((pack) => pack.packId === packId.value)?.blockCount
  );

  function closePreview() {
    previewRequest++;
    previewId.value = undefined;
    preview.value = undefined;
  }

  async function loadBlocks() {
    const id = packId.value;
    const api = props.storyBlockApi;
    if (!api || !id || loading.value) return false;
    const request = generation;
    loading.value = true;
    try {
      const pack = await api.getPack({ packId: id });
      if (request !== generation) return false;
      if (pack.packId !== id) throw new Error(t("rewriteSourceLoadFailed"));
      if (packRevision !== undefined && packRevision !== pack.revision)
        closePreview();
      packRevision = pack.revision;
      blocks.value = [...pack.blocks].sort((a, b) => a.order - b.order);
      const currentIds = new Set(blocks.value.map(({ blockId }) => blockId));
      for (const id of selected.value)
        if (!currentIds.has(id)) selected.value.delete(id);
      loaded.value = true;
      return true;
    } catch {
      if (request === generation) uiMessage.error(t("rewriteSourceLoadFailed"));
      return false;
    } finally {
      if (request === generation) loading.value = false;
    }
  }

  async function loadPacks() {
    if (!props.storyBlockApi) return;
    const request = ++packRequest;
    try {
      const result = await props.storyBlockApi.listPacks();
      if (request === packRequest) packs.value = result;
    } catch {
      if (request === packRequest)
        uiMessage.error(t("rewriteSourceLoadFailed"));
    }
  }

  watch(
    [bookId, packId],
    () => {
      generation++;
      packRequest++;
      packRevision = undefined;
      loading.value = false;
      loaded.value = false;
      blocks.value = [];
      packs.value = [];
      selected.value.clear();
      closePreview();
      query.value = "";
      filter.value = "all";
      modal.value = undefined;
      pickedPack.value = "";
      if (!packId.value) expanded.value = false;
      else if (expanded.value) void loadBlocks();
      else void loadPacks();
    },
    { immediate: true }
  );

  watch(
    () => props.launch,
    (launch) => {
      if (launch && launch.bookId === bookId.value) {
        expanded.value = true;
        void loadBlocks();
      }
    },
    { immediate: true }
  );

  onScopeDispose(() => {
    generation++;
    packRequest++;
    previewRequest++;
  });

  function toggle() {
    expanded.value = !expanded.value;
    if (expanded.value) void loadBlocks();
    else closePreview();
  }

  async function readBlock(blockId: string) {
    const id = packId.value;
    const api = props.storyBlockApi;
    if (!id || !api) return;
    const request = ++previewRequest;
    previewId.value = blockId;
    preview.value = undefined;
    try {
      const result = await api.readBlockText({ packId: id, blockId });
      if (request !== previewRequest) return;
      if (result.packId !== id || result.block.blockId !== blockId)
        throw new Error(t("rewriteSourceReadFailed"));
      if (result.packRevision !== packRevision) {
        closePreview();
        if (await loadBlocks())
          uiMessage.warning(t("rewriteSourcePackUpdated"));
        return;
      }
      preview.value = result;
    } catch {
      if (request !== previewRequest) return;
      closePreview();
      uiMessage.error(t("rewriteSourceReadFailed"));
    }
  }

  function choosePack() {
    modal.value = "bind";
    pickedPack.value = packId.value ?? "";
    void loadPacks();
  }

  async function mutate(
    action: (
      api: NonNullable<LongRewriteSourceProps["longApi"]>,
      id: string
    ) => Promise<LongOpenBookResult>
  ) {
    const id = bookId.value;
    const api = props.longApi;
    if (!api || !id || mutating.value) return false;
    const request = generation;
    mutating.value = true;
    try {
      const { book } = await action(api, id);
      if (book.workspaceIndex.bookId !== id) return false;
      publish(book.workspaceIndex);
      return request === generation;
    } catch {
      if (request === generation) uiMessage.error(t("rewriteSourceSaveFailed"));
      return false;
    } finally {
      mutating.value = false;
    }
  }

  async function bind() {
    const id = pickedPack.value;
    if (!packs.value.some((pack) => pack.packId === id && pack.blockCount > 0))
      return;
    if (
      await mutate((api, bookId) =>
        api.bindRewriteSource({ bookId, packId: id })
      )
    ) {
      modal.value = undefined;
      uiMessage.success(t("rewriteSourceBound"));
    }
  }

  async function unbind() {
    if (await mutate((api, bookId) => api.unbindRewriteSource({ bookId }))) {
      modal.value = undefined;
      uiMessage.success(t("rewriteSourceUnbound"));
    }
  }

  function updateBlock(
    blockId: string,
    state: { status?: LongRewriteBlockStatus; note?: string }
  ) {
    return mutate((api, bookId) =>
      api.updateRewriteBlockState({ bookId, blockId, ...state })
    );
  }

  return {
    source,
    expanded,
    loading,
    selected,
    preview,
    previewId,
    query,
    filter,
    modal,
    pickedPack,
    mutating,
    packs,
    chosen,
    visibleBlocks,
    usedCount,
    total,
    statusFor,
    noteFor,
    toggle,
    readBlock,
    closePreview,
    choosePack,
    bind,
    unbind,
    updateBlock
  };
}
