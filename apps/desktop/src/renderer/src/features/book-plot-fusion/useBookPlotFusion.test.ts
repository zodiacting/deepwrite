// @vitest-environment deepwrite-renderer
import { defineComponent, ref } from "vue";
import { dismissUiMessage, uiMessageItems } from "../../ui-feedback";
import { describe, expect, it, vi } from "vitest";
import type { BookPlotFusionUpdateStateInput } from "@maomaoxiezuo/contracts/renderer";
import {
  settleBindings,
  useBindingInteractions
} from "../../components/bookBindings.test-support";
import { block, node, referenceBlock, state } from "./fusion.test-support";
import { useBookPlotFusion } from "./useBookPlotFusion";
import { notifyBookPlotFusionTargetsChanged } from "./target-refresh";

const render = useBindingInteractions();
async function setup() {
  const projectId = ref("test");
  let current = structuredClone(state);
  const updateState = vi.fn(
    async ({ patch, expectedRevision }: BookPlotFusionUpdateStateInput) => {
      expect(expectedRevision).toBe(current.revision);
      current = {
        ...current,
        blocks: patch.blocks ?? current.blocks,
        tree: patch.tree ?? current.tree,
        revision: current.revision + 1
      };
      return current;
    }
  );
  const prefetchReferenceBlocks = vi.fn(async () => {});
  const getState = vi.fn(async () => current);
  const listLegacySessions = vi.fn(async () => ({ sessions: [] }));
  Object.assign(window, {
    maomaoxiezuo: {
      bookPlotFusion: {
        getState,
        prefetchReferenceBlocks,
        updateState,
        listLegacySessions
      }
    }
  });
  let fusion!: ReturnType<typeof useBookPlotFusion>;
  render(
    defineComponent({
      setup() {
        fusion = useBookPlotFusion(() => ({
          projectType: "short",
          projectId: projectId.value,
          title: "测试"
        }));
        return () => null;
      }
    })
  );
  await settleBindings();
  return {
    fusion,
    projectId,
    prefetchReferenceBlocks,
    listLegacySessions,
    getState,
    updateState,
    order: () => fusion.nodes.value.map((n) => n.blockId)
  };
}

describe("book fusion CAS", () => {
  it("reads old sessions only on request and can retry an interrupted lookup without disturbing the work", async () => {
    const { fusion, listLegacySessions } = await setup();
    expect(listLegacySessions).not.toHaveBeenCalled();
    listLegacySessions.mockRejectedValueOnce(new Error("account changed"));
    await fusion.refreshLegacySessions();
    expect(fusion.legacyLoadFailed.value).toBe(true);
    await fusion.refreshLegacySessions();
    expect(fusion.legacyLoadFailed.value).toBe(false);
    expect(fusion.state.value?.tree).toEqual(state.tree);
  });
  it("warms only new official blocks after each drop without waiting for the previous download", async () => {
    const { fusion, prefetchReferenceBlocks, updateState } = await setup();
    const c = referenceBlock("c", "初见");
    const d = referenceBlock("d", "追逐");
    let release!: () => void;
    prefetchReferenceBlocks.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        })
    );
    prefetchReferenceBlocks.mockRejectedValueOnce(new Error("offline"));
    const target = { parentId: null, placement: "root_end" } as const;
    expect(await fusion.insertBlockAt(c, target)).toBe(true);
    expect(prefetchReferenceBlocks).toHaveBeenCalledWith({
      blocks: [c.sourceRef]
    });
    expect(await fusion.insertBlockAt(d, target)).toBe(true);
    release();
    expect(prefetchReferenceBlocks).toHaveBeenLastCalledWith({
      blocks: [d.sourceRef]
    });
    expect(fusion.selectedNodeId.value).toBeNull();
    expect(fusion.state.value?.revision).toBe(3);
    await fusion.insertBlockAt(c, target);
    await fusion.addBlocks([d, block("paste", "本地")]);
    await fusion.updateNode("n-a", { instruction: "注释" });
    updateState.mockRejectedValueOnce(new Error("conflict"));
    expect(await fusion.addBlocks([referenceBlock("e", "未保存")])).toBe(false);
    expect(prefetchReferenceBlocks).toHaveBeenCalledTimes(2);
    for (const message of uiMessageItems.value) dismissUiMessage(message.id);
  });
  it("batches unique newly acknowledged references within the IPC limit", async () => {
    const { fusion, prefetchReferenceBlocks } = await setup();
    const refs = Array.from({ length: 257 }, (_, i) =>
      referenceBlock(`ref_${i}`, `事件${i}`)
    );
    await fusion.addBlocks([...refs, refs[0]!, state.blocks.a!]);
    expect(prefetchReferenceBlocks).toHaveBeenCalledTimes(2);
    expect(prefetchReferenceBlocks).toHaveBeenNthCalledWith(1, {
      blocks: refs.slice(0, 256).map((b) => b.sourceRef)
    });
    expect(prefetchReferenceBlocks).toHaveBeenNthCalledWith(2, {
      blocks: [refs[256]!.sourceRef]
    });
  });
  it("adds three events after eight and does not write duplicates on retry", async () => {
    const { fusion, updateState } = await setup();
    const additions = Array.from({ length: 9 }, (_, i) =>
      block(`id_${i + 3}`, `第${i + 3}件`)
    );
    await fusion.addBlocks(additions.slice(0, 6));
    const old = fusion.state.value!.tree;
    expect(old).toHaveLength(8);
    await fusion.addBlocks(additions.slice(6));
    await fusion.addBlocks(additions);
    expect(updateState).toHaveBeenCalledTimes(2);
    expect(fusion.state.value!.tree.slice(0, 8)).toEqual(old);
    expect(fusion.state.value!.tree).toHaveLength(11);
  });
  it("refreshes target links after an approved creation notification", async () => {
    const { getState, fusion } = await setup();
    notifyBookPlotFusionTargetsChanged({
      projectType: "short",
      projectId: "test"
    });
    await settleBindings();
    expect(getState).toHaveBeenCalledTimes(2);
    expect(fusion.state.value?.tree).toEqual(state.tree);
  });
  it.each(["before", "child", "after", "root_end"] as const)(
    "inserts %s atomically",
    async (placement) => {
      const { fusion, updateState, order } = await setup();
      const c = block("c", "初见");
      expect(
        await fusion.insertBlockAt(c, {
          placement,
          parentId: placement === "child" ? "n-a" : null,
          anchorId:
            placement === "before" || placement === "after" ? "n-a" : undefined
        })
      ).toBe(true);
      expect(updateState).toHaveBeenCalledOnce();
      const patch = updateState.mock.calls[0]![0].patch;
      expect(patch.blocks?.c).toEqual(c);
      expect(patch.tree?.find((n) => n.blockId === "c")).toMatchObject(
        placement === "child"
          ? { parentId: "n-a", order: 1, relation: "fusion_group" }
          : {
              parentId: null,
              order: placement === "before" ? 0 : 1,
              relation: "sequence"
            }
      );
      expect(order()).toEqual(
        placement === "before" ? ["c", "a", "b"] : ["a", "b", "c"]
      );
      expect(fusion.selectedNodeId.value).toBeNull();
    }
  );
  it("rejects self, descendants and stale anchors; moves a used block without replacing it", async () => {
    const { fusion, updateState, order } = await setup();
    expect(await fusion.moveNode("n-a", "n-b", undefined, "child")).toBe(false);
    expect(await fusion.moveNode("n-a", null, "n-a", "after")).toBe(false);
    expect(await fusion.moveNode("n-b", null, "gone", "before")).toBe(false);
    expect(await fusion.insertBlockAt(state.blocks.a!)).toBe(false);
    expect(
      await fusion.insertBlockAt(state.blocks.a!, {
        parentId: null,
        placement: "root_end"
      })
    ).toBe(false);
    expect(await fusion.moveNode("n-b", "n-a", undefined, "child")).toBe(false);
    expect(updateState).not.toHaveBeenCalled();
    await fusion.insertBlockAt(block("b", "不覆盖"), {
      parentId: null,
      anchorId: "n-a",
      placement: "before"
    });
    expect(order()).toEqual(["b", "a"]);
    expect(updateState.mock.calls[0]![0].patch.blocks).toBeUndefined();
    expect(fusion.state.value?.blocks.b?.title).toBe("子节点");
  });
  it("deduplicates a batch and serializes the next gesture against its receipt", async () => {
    const { fusion, updateState, order } = await setup();
    const c = block("c", "初见");
    await Promise.all([
      fusion.addBlocks([c, c, state.blocks.a!, block("d", "重逢")]),
      fusion.addBlocks([block("e", "结尾")])
    ]);
    expect(order()).toEqual(["a", "b", "c", "d", "e"]);
    expect(
      updateState.mock.calls.map(([input]) => input.expectedRevision)
    ).toEqual([1, 2]);
    expect(updateState.mock.calls[0]![0].patch.tree).toHaveLength(4);
  });
  it("links an unseen block in one write, strips presentation fields and never unlinks on repeated drop", async () => {
    const { fusion, updateState } = await setup();
    const payload = {
      kind: "source_block" as const,
      block: block("c", "初见")
    };
    const target = {
      kind: "long_arc" as const,
      targetId: "one",
      title: "场景"
    };
    await fusion.linkTarget(payload, target);
    await fusion.linkTarget(payload, target);
    expect(updateState).toHaveBeenCalledOnce();
    expect(fusion.nodes.value.at(-1)?.targetLinks).toEqual([
      { kind: "long_arc", targetId: "one" }
    ]);
  });
  it("does not apply late receipts or queued writes to a different project", async () => {
    const { fusion, updateState, projectId, order, prefetchReferenceBlocks } =
      await setup();
    let resolve!: (value: typeof state) => void;
    updateState.mockImplementationOnce(
      () => new Promise((done) => (resolve = done))
    );
    const old = referenceBlock("c", "旧作");
    const writing = fusion.addBlocks([old]);
    const queued = fusion.moveNode("n-b", null, "n-a", "before");
    await settleBindings();
    projectId.value = "another";
    await settleBindings();
    resolve({
      ...state,
      blocks: { ...state.blocks, c: old },
      tree: [...state.tree, node("n-c", "c", null, 1)],
      revision: 2
    });
    expect(await Promise.all([writing, queued])).toEqual([false, false]);
    expect(updateState).toHaveBeenCalledOnce();
    expect(prefetchReferenceBlocks).not.toHaveBeenCalled();
    expect(order()).toEqual(["a", "b"]);
    expect(fusion.state.value?.revision).toBe(1);
  });
  it("preserves the acknowledged style anchor on CAS rejection", async () => {
    const { fusion, updateState } = await setup();
    await fusion.updateNode("n-a", { styleAnchor: true });
    updateState.mockRejectedValueOnce(new Error("conflict"));
    expect(await fusion.updateNode("n-b", { styleAnchor: true })).toBe(false);
    expect(uiMessageItems.value[0]?.kind).toBe("error");
    dismissUiMessage(uiMessageItems.value[0]!.id);
    expect(fusion.nodes.value.find((n) => n.styleAnchor)?.nodeId).toBe("n-a");
  });
});
