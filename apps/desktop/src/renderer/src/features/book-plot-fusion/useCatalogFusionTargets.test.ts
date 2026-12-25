// @vitest-environment deepwrite-renderer
import { defineComponent, shallowRef } from "vue";
import type {
  Book,
  CatalogIndexSnapshot
} from "@maomaoxiezuo/contracts/renderer";
import { describe, expect, it, vi } from "vitest";
import {
  settleBindings,
  useBindingInteractions
} from "../../components/bookBindings.test-support";
import { notifyBookPlotFusionTargetsChanged } from "./target-refresh";
import { useCatalogFusionTargets } from "./useCatalogFusionTargets";

const render = useBindingInteractions();

function book(plotIds: readonly string[]): Book {
  return {
    id: "book-catalog",
    title: "作品",
    plotStructure: {
      format: "list",
      items: plotIds.map((id, index) => ({ id, title: `剧情 ${index + 1}` }))
    },
    characterStructure: { format: "list", items: [] },
    plotStages: [],
    draft: { sections: [] }
  } as unknown as Book;
}

describe("catalog fusion target refresh", () => {
  it("ignores a late first lookup after a newer catalog refresh", async () => {
    let resolveOld!: (snapshot: CatalogIndexSnapshot) => void;
    const old = new Promise<CatalogIndexSnapshot>((resolve) => { resolveOld = resolve; });
    const snapshot = (id: string) => ({ books: [book([id])] }) as unknown as CatalogIndexSnapshot;
    const index = vi.fn(async () => snapshot("new")).mockReturnValueOnce(old);
    Object.assign(window, { maomaoxiezuo: { catalog: { index } } });
    let targets!: ReturnType<typeof useCatalogFusionTargets>;
    render(defineComponent({
      setup() {
        targets = useCatalogFusionTargets(() => ({
          title: "本书", workspaceId: "book-catalog", workspaceType: "short", bookPlotFusionView: true
        }) as never);
        return () => null;
      }
    }));
    notifyBookPlotFusionTargetsChanged({ projectType: "short", projectId: "book-catalog" });
    await settleBindings();
    resolveOld(snapshot("old"));
    await settleBindings();
    expect(index).toHaveBeenCalledTimes(2);
    const ids = targets.fusionTargets.value.map(({ targetId }) => targetId);
    expect(ids).toContain("new");
    expect(ids).not.toContain("old");
    expect(targets.activeDocumentFusionTargets.value).toEqual([]);
  });

  it("reloads the current catalog index after an approved target link", async () => {
    let currentBook = book([]);
    const index = vi.fn(
      async () =>
        ({
          books: [currentBook]
        }) as unknown as CatalogIndexSnapshot
    );
    Object.assign(window, {
      maomaoxiezuo: {
        catalog: {
          index,
          snapshot: vi.fn(() => {
            throw new Error("Must not load manuscripts for target labels");
          })
        }
      }
    });
    const document = shallowRef({
      id: "doc",
      title: "正文",
      workspaceId: "book-catalog",
      workspaceType: "short",
      bookPlotFusionView: true
    } as never);
    let targets!: ReturnType<typeof useCatalogFusionTargets>;
    render(
      defineComponent({
        setup() {
          targets = useCatalogFusionTargets(() => document.value);
          return () => null;
        }
      })
    );
    await settleBindings();
    expect(index).toHaveBeenCalledOnce();
    expect(
      targets.fusionTargets.value.map(({ targetId }) => targetId)
    ).not.toContain("plot-new");

    currentBook = book(["plot-new"]);
    notifyBookPlotFusionTargetsChanged({
      projectType: "short",
      projectId: "book-catalog"
    });
    await settleBindings();

    expect(index).toHaveBeenCalledTimes(2);
    expect(
      targets.fusionTargets.value.map(({ targetId }) => targetId)
    ).toContain("plot-new");
  });
});
