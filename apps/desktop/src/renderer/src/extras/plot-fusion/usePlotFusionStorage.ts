import { onBeforeUnmount, ref, shallowRef } from "vue";
import {
  PlotFusionPatchSchema,
  resolveEffectivePlotNodeIds
} from "@maomaoxiezuo/contracts/renderer";
import type {
  PlotFusionApi,
  PlotFusionBlock,
  PlotFusionPatch,
  PlotFusionRequest,
  PlotFusionSession,
  PlotFusionSessionSummary
} from "@maomaoxiezuo/contracts/renderer";
import { uiMessage } from "../../ui-feedback";
import { addBlock, type TreePlacement } from "./plotFusionTree";
import { report } from "./usePlotFusionRun";
import { t } from "./messages";

export function usePlotFusionStorage(api: PlotFusionApi) {
  const session = shallowRef<PlotFusionSession>();
  const sessions = shallowRef<PlotFusionSessionSummary[]>([]);
  const unsaved = ref(false);
  const adding = shallowRef<Promise<void>>();
  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: PlotFusionPatch | undefined;
  let saving: Promise<void> | undefined;

  function remember(s: PlotFusionSession) {
    const { sessionId, title, createdAt, updatedAt, cacheRetention } = s;
    sessions.value = [
      {
        sessionId,
        title,
        createdAt,
        updatedAt,
        cacheRetention,
        blockCount: Object.keys(s.blocks).length,
        turnCount: s.turns.length
      },
      ...sessions.value.filter((row) => row.sessionId !== sessionId)
    ];
  }
  function accept(s: PlotFusionSession) {
    session.value = s;
    remember(s);
  }
  async function write() {
    while (pending && session.value) {
      const patch = pending;
      pending = undefined;
      try {
        const saved = await api.updateSession({
          sessionId: session.value.sessionId,
          patch
        });
        // Edits made while the bridge was busy always win over the old receipt.
        if (!pending) accept(saved);
      } catch (error) {
        pending = Object.assign({}, patch, pending);
        throw error;
      }
    }
    unsaved.value = false;
  }
  // A range is not a block until Main returns its versioned identity and size.
  // Only lock the add action; sends and navigation flush this read in order.
  function add(
    input: PlotFusionRequest<"previewBlock">,
    placement?: TreePlacement
  ) {
    if (adding.value || !session.value) return;
    const id = session.value.sessionId;
    adding.value = api
      .previewBlock(input)
      .then(({ block }) => {
        if (disposed || session.value?.sessionId !== id) return;
        patch(addBlock(session.value, block, placement));
        uiMessage.success(t("added", { name: block.title }));
      })
      .finally(() => {
        adding.value = undefined;
      });
    void adding.value.catch(report);
  }
  // Source lists already contain validated, versioned blocks. Reuse them directly
  // so dragging an existing block into the tree is immediate and never waits for
  // a second preview IPC round-trip.
  function addResolvedBlock(block: PlotFusionBlock, placement?: TreePlacement) {
    if (!session.value) return;
    patch(addBlock(session.value, block, placement));
    uiMessage.success(t("added", { name: block.title }));
  }
  function addResolvedBlocks(blocks: readonly PlotFusionBlock[]) {
    const current = session.value;
    if (!current || !blocks.length) return;
    let next = current;
    for (const block of blocks) next = { ...next, ...addBlock(next, block) };
    patch(
      PlotFusionPatchSchema.parse({ tree: next.tree, blocks: next.blocks })
    );
    uiMessage.success(t("packBlocksAdded", { count: blocks.length }));
  }
  async function flush() {
    if (adding.value) await adding.value;
    clearTimeout(timer);
    while (pending || saving) {
      saving ??= write().finally(() => {
        saving = undefined;
      });
      await saving;
    }
  }
  function patch(changes: PlotFusionPatch) {
    if (!session.value) return;
    const patch = Object.fromEntries(
      Object.entries(changes).filter(([, v]) => v !== undefined)
    );
    const effective = changes.tree && resolveEffectivePlotNodeIds(changes.tree);
    session.value = {
      ...session.value,
      ...patch,
      ...(changes.tree
        ? {
            styleAnchorNodeId:
              changes.tree.find(
                (n) => effective?.has(n.nodeId) && n.styleAnchor
              )?.nodeId ?? null
          }
        : {})
    };
    pending = { ...pending, ...patch };
    unsaved.value = true;
    clearTimeout(timer);
    timer = setTimeout(() => void flush().catch(report), 300);
  }
  onBeforeUnmount(() => {
    disposed = true;
    clearTimeout(timer);
    if (pending) void flush().catch(report);
  });

  async function load(id?: string) {
    sessions.value = await api.listSessions();
    const sessionId =
      id ??
      [...sessions.value].sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      )[0]?.sessionId;
    if (!sessionId) return create();
    const s = await api.getSession({ sessionId });
    accept(s);
    // Main sorts by updatedAt. A read-only switch should also resume tomorrow.
    if (id) patch({});
  }
  async function create() {
    accept(
      await api.createSession({ includeRawText: false, cacheRetention: "long" })
    );
  }
  async function remove() {
    const s = session.value;
    if (!s || !window.confirm(t("confirmDelete", { name: s.title }))) return;
    if (!(await api.deleteSession({ sessionId: s.sessionId })))
      throw new Error(t("failed"));
    session.value = undefined;
    sessions.value = sessions.value.filter(
      (row) => row.sessionId !== s.sessionId
    );
    await load();
  }
  return {
    session,
    sessions,
    adding,
    add,
    addResolvedBlock,
    addResolvedBlocks,
    unsaved,
    load,
    create,
    remove,
    patch,
    flush,
    accept
  };
}
