import { computed, onScopeDispose, ref, shallowRef } from "vue";
import type {
  StoryBlockLibraryApi,
  StoryBlockPack,
  StoryBlockPackSummary,
  StoryBlockReadResult
} from "@maomaoxiezuo/contracts/renderer";
import { uiMessage } from "../../ui-feedback";
import { t } from "./storyBlockPresentation";
import { useStoryBlockMutations } from "./useStoryBlockMutations";

export function useStoryBlockLibrary(api: StoryBlockLibraryApi | undefined) {
  const packs = shallowRef<StoryBlockPackSummary[]>([]);
  const packId = ref("");
  const pack = shallowRef<StoryBlockPack>();
  const blockId = ref("");
  const read = shallowRef<StoryBlockReadResult>();
  const selection = shallowRef(new Set<string>());
  const loading = ref(false);
  const reading = ref(false);
  let packRead = 0;
  let blockRead = 0;
  let listing = 0;
  let active = true;
  onScopeDispose(() => {
    active = false;
  });
  const blocks = computed(() =>
    [...(pack.value?.blocks ?? [])].sort((a, b) => a.order - b.order)
  );
  const block = computed(() =>
    blocks.value.find((entry) => entry.blockId === blockId.value)
  );
  const selectedIds = computed(() =>
    blocks.value
      .filter((entry) => selection.value.has(entry.blockId))
      .map((entry) => entry.blockId)
  );
  const summary = computed(() =>
    packs.value.find(
      (entry) =>
        entry.packId === pack.value?.packId &&
        entry.revision === pack.value?.revision
    )
  );
  const query = ref("");
  const tag = ref("");
  const character = ref("");
  const tags = computed(() =>
    [...new Set(blocks.value.flatMap((entry) => entry.meta.tags))].sort()
  );
  const characters = computed(() =>
    [...new Set(blocks.value.flatMap((entry) => entry.meta.characters))].sort()
  );
  const visibleBlocks = computed(() => {
    const needle = query.value.trim().toLocaleLowerCase();
    return blocks.value.filter(
      (entry) =>
        (!tag.value || entry.meta.tags.includes(tag.value)) &&
        (!character.value || entry.meta.characters.includes(character.value)) &&
        [
          entry.title,
          entry.chapterLabel,
          entry.summary,
          entry.meta.conflict,
          entry.meta.turnSummary,
          entry.meta.hookOrPayoff,
          ...entry.meta.tags,
          ...entry.meta.characters
        ].some((value) => value?.toLocaleLowerCase().includes(needle))
    );
  });
  function toggle(id: string, checked: boolean) {
    const next = new Set(selection.value);
    if (checked) next.add(id);
    else next.delete(id);
    selection.value = next;
  }
  async function inspect(id: string) {
    const current = pack.value;
    const ticket = ++blockRead;
    blockId.value = id;
    read.value = undefined;
    reading.value = false;
    if (!api || !current || !id) return;
    reading.value = true;
    try {
      const result = await api.readBlockText({
        packId: current.packId,
        blockId: id
      });
      if (!active || ticket !== blockRead) return;
      if (
        result.packId !== current.packId ||
        result.packRevision !== current.revision ||
        result.block.blockId !== id ||
        result.block.revision !== block.value?.revision
      )
        throw new Error("Story block revision mismatch");
      read.value = result;
    } catch {
      if (active && ticket === blockRead) uiMessage.error(t("readFailed"));
    } finally {
      if (active && ticket === blockRead) reading.value = false;
    }
  }
  function apply(next: StoryBlockPack, focus?: string) {
    pack.value = next;
    const valid = new Set(next.blocks.map((entry) => entry.blockId));
    selection.value = new Set(
      [...selection.value].filter((id) => valid.has(id))
    );
    if (tag.value && !tags.value.includes(tag.value)) tag.value = "";
    if (character.value && !characters.value.includes(character.value))
      character.value = "";
    void inspect(
      focus ??
        (valid.has(blockId.value)
          ? blockId.value
          : (blocks.value[0]?.blockId ?? ""))
    );
  }
  async function select(id: string) {
    if (!api) return;
    const ticket = ++packRead;
    if (id !== packId.value) {
      pack.value = undefined;
      query.value = tag.value = character.value = "";
      selection.value = new Set();
      void inspect("");
    }
    packId.value = id;
    loading.value = !!id;
    if (!id) return;
    try {
      const next = await api.getPack({ packId: id });
      if (!active || ticket !== packRead) return;
      if (next.packId !== id) throw new Error("Story block pack mismatch");
      if ((pack.value?.revision ?? 0) <= next.revision) apply(next);
    } catch {
      if (active && ticket === packRead) uiMessage.error(t("loadPackFailed"));
    } finally {
      if (active && ticket === packRead) loading.value = false;
    }
  }
  async function list() {
    if (!api) return;
    const ticket = ++listing;
    try {
      const rows = await api.listPacks();
      if (active && ticket === listing) {
        packs.value = rows;
        return rows;
      }
    } catch {
      if (active && ticket === listing) uiMessage.error(t("loadFailed"));
    }
  }
  async function load(initial?: string) {
    const ticket = packRead;
    const rows = await list();
    if (!rows || ticket !== packRead) return;
    await select(
      initial ??
        rows.find((entry) => entry.packId === packId.value)?.packId ??
        rows[0]?.packId ??
        ""
    );
  }
  return {
    packs,
    pack,
    summary,
    packId,
    block,
    blockId,
    blocks,
    read,
    selectedIds,
    query,
    tag,
    character,
    tags,
    characters,
    visibleBlocks,
    loading,
    reading,
    load,
    select,
    inspect,
    toggle,
    ...useStoryBlockMutations({
      api,
      pack,
      packId,
      blocks,
      selectedIds,
      loading,
      apply,
      list,
      load,
      select,
      isActive: () => active
    })
  };
}
