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
  it("reloads the current catalog snapshot after an approved target link", async () => {
    let currentBook = book([]);
    const snapshot = vi.fn(
      async () =>
        ({
          books: [currentBook]
        }) as unknown as CatalogIndexSnapshot
    );
    Object.assign(window, { maomaoxiezuo: { catalog: { snapshot } } });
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
    expect(snapshot).toHaveBeenCalledOnce();
    expect(
      targets.fusionTargets.value.map(({ targetId }) => targetId)
    ).not.toContain("plot-new");

    currentBook = book(["plot-new"]);
    notifyBookPlotFusionTargetsChanged({
      projectType: "short",
      projectId: "book-catalog"
    });
    await settleBindings();

    expect(snapshot).toHaveBeenCalledTimes(2);
    expect(
      targets.fusionTargets.value.map(({ targetId }) => targetId)
    ).toContain("plot-new");
  });
});
