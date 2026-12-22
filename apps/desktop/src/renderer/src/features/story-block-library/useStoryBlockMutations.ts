import { ref, type Ref } from "vue";
import type {
  StoryBlock,
  StoryBlockCreateManualBlockInput,
  StoryBlockCreatePackFromSourceInput,
  StoryBlockLibraryApi,
  StoryBlockPack,
  StoryBlockSplitBlockInput,
  StoryBlockUpdateBlockInput,
  StoryBlockUpdatePackMetaInput
} from "@maomaoxiezuo/contracts/renderer";
import { uiMessage } from "../../ui-feedback";
import { t } from "./storyBlockPresentation";

type PackRevision = { packId: string; expectedRevision: number };
type Details<T> = Omit<T, keyof PackRevision>;

export function useStoryBlockMutations({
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
  isActive
}: {
  api: StoryBlockLibraryApi | undefined;
  pack: Ref<StoryBlockPack | undefined>;
  packId: Readonly<Ref<string>>;
  blocks: Readonly<Ref<StoryBlock[]>>;
  selectedIds: Readonly<Ref<string[]>>;
  loading: Readonly<Ref<boolean>>;
  apply: (pack: StoryBlockPack, focus?: string) => void;
  list: () => Promise<unknown>;
  load: () => Promise<void>;
  select: (packId: string) => Promise<void>;
  isActive: () => boolean;
}) {
  const pending = ref(false);
  async function mutate(
    operation: (revision: PackRevision) => Promise<StoryBlockPack>,
    optimistic?: (current: StoryBlockPack) => StoryBlockPack,
    focusNew = false
  ) {
    const current = pack.value;
    if (!api || !current || loading.value || pending.value) return false;
    pending.value = true;
    const optimisticPack = optimistic?.(current);
    if (optimisticPack) pack.value = optimisticPack;
    try {
      const next = await operation({
        packId: current.packId,
        expectedRevision: current.revision
      });
      if (!isActive()) return false;
      if (next.packId !== current.packId || next.revision <= current.revision)
        throw new Error("Story block write receipt mismatch");
      if (
        packId.value === current.packId &&
        (pack.value?.revision ?? 0) < next.revision
      ) {
        const known = focusNew
          ? new Set(current.blocks.map((entry) => entry.blockId))
          : undefined;
        apply(
          next,
          known
            ? next.blocks.find((entry) => !known.has(entry.blockId))?.blockId
            : undefined
        );
      }
      await list();
      if (isActive()) uiMessage.success(t("saved"));
      return true;
    } catch {
      if (isActive() && optimisticPack && pack.value === optimisticPack)
        pack.value = current;
      if (isActive()) uiMessage.error(t("saveFailed"));
      return false;
    } finally {
      pending.value = false;
    }
  }
  function updateMeta(input: Details<StoryBlockUpdatePackMetaInput>) {
    return mutate(
      (revision) => api!.updatePackMeta({ ...revision, ...input }),
      (current) => ({
        ...current,
        title: input.title ?? current.title,
        author: input.author ?? current.author,
        genre: input.genre ?? current.genre,
        tags: input.tags ?? current.tags
      })
    );
  }
  function updateBlock(input: Details<StoryBlockUpdateBlockInput>) {
    const { blockId: id, expandToFullChapter, meta, title, summary } = input;
    return mutate(
      (revision) => api!.updateBlock({ ...revision, ...input }),
      expandToFullChapter
        ? undefined
        : (current) => ({
            ...current,
            blocks: current.blocks.map((entry) =>
              entry.blockId === id
                ? {
                    ...entry,
                    title: title ?? entry.title,
                    summary: summary ?? entry.summary,
                    meta: {
                      ...entry.meta,
                      ...meta,
                      characters: meta?.characters ?? entry.meta.characters,
                      tags: meta?.tags ?? entry.meta.tags
                    }
                  }
                : entry
            )
          })
    );
  }
  function move(id: string, direction: number) {
    const ordered = [...blocks.value];
    const index = ordered.findIndex((entry) => entry.blockId === id);
    if (index < 0 || !ordered[index + direction]) return;
    [ordered[index], ordered[index + direction]] = [
      ordered[index + direction]!,
      ordered[index]!
    ];
    const next = ordered.map((entry, order) => ({
      ...entry,
      order: order + 1
    }));
    return mutate(
      (revision) =>
        api!.reorderBlocks({
          ...revision,
          blockIds: next.map((entry) => entry.blockId)
        }),
      (current) => ({ ...current, blocks: next })
    );
  }
  function merge() {
    const blockIds = selectedIds.value;
    if (blockIds.length < 2) return;
    return mutate(
      (revision) => api!.mergeBlocks({ ...revision, blockIds }),
      undefined,
      true
    );
  }
  function split(input: Details<StoryBlockSplitBlockInput>) {
    return mutate(
      (revision) => api!.splitBlock({ ...revision, ...input }),
      undefined,
      true
    );
  }
  function removeBlock(id: string) {
    return mutate((revision) => api!.deleteBlock({ ...revision, blockId: id }));
  }
  function createBlock(input: Details<StoryBlockCreateManualBlockInput>) {
    return mutate(
      (revision) => api!.createManualBlock({ ...revision, ...input }),
      undefined,
      true
    );
  }
  async function importPack(input: StoryBlockCreatePackFromSourceInput) {
    if (!api || pending.value || loading.value) return false;
    pending.value = true;
    try {
      const next = await api.createPackFromSource(input);
      if (!isActive()) return false;
      await list();
      if (isActive()) await select(next.packId);
      if (isActive()) uiMessage.success(t("imported"));
      return true;
    } catch {
      if (isActive()) uiMessage.error(t("importFailed"));
      return false;
    } finally {
      pending.value = false;
    }
  }
  async function removePack() {
    const packToDelete = pack.value;
    if (!api || !packToDelete || pending.value || loading.value) return;
    pending.value = true;
    try {
      await api.deletePack({
        packId: packToDelete.packId,
        expectedRevision: packToDelete.revision
      });
      if (!isActive()) return;
      if (packId.value === packToDelete.packId) await select("");
      await load();
      if (isActive()) uiMessage.success(t("deleted"));
    } catch {
      if (isActive()) uiMessage.error(t("saveFailed"));
    } finally {
      pending.value = false;
    }
  }
  return {
    pending,
    updateMeta,
    updateBlock,
    move,
    merge,
    split,
    removeBlock,
    createBlock,
    importPack,
    removePack
  };
}
