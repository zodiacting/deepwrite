// @vitest-environment deepwrite-renderer
import { nextTick } from "vue";
import { describe, expect, it } from "vitest";
import { activate } from "./bookBindings.test-support";
import {
  mount,
  check,
  section,
  submit,
  settle,
  byClass,
  sharedSources as sources,
  cloud,
  emptySkills,
  emptyMaterials,
  syncCatalog,
  loadRuntimeSkills,
  localSkillRead,
  catalog
} from "./bookBindingsDialog.test-support";

describe("unified Maomao book bindings", () => {
  it("marks absent cloud bindings only after a clean catalog load", async () => {
    let finish!: (value: { items: (typeof cloud)[] }) => void;
    syncCatalog.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    const view = await mount("short", {
      ...emptySkills(),
      general: ["cloud:gone", "cloud:story"]
    });
    const missing = () =>
      view
        .nodes()
        .filter(
          ({ tag, props }) =>
            tag === "li" && String(props.class).includes("is-missing")
        );
    expect(missing()).toHaveLength(0);
    finish({ items: [cloud] });
    await settle();
    expect(missing().map(({ props }) => props.title)).toEqual(["cloud:gone"]);
    let fail!: (error: Error) => void;
    syncCatalog.mockReturnValueOnce(
      new Promise((_, reject) => {
        fail = reject;
      })
    );
    const refresh = byClass(view.nodes(), "book-bindings-error").children.find(
      ({ tag }) => tag === "button"
    )!;
    activate(refresh);
    await settle();
    expect(missing()).toHaveLength(0);
    fail(new Error("offline"));
    await settle();
    expect(missing()).toHaveLength(0);
  });

  it.each(["short", "script", "long"] as const)(
    "saves cloud references, materials and supported cloud teams for %s books",
    async (type) => {
      const view = await mount(type);
      check(view, cloud.name);
      await nextTick();
      expect(
        view
          .nodes()
          .find(({ tag, props }) => tag === "li" && props.title === cloud.name)
      ).toBeDefined();
      section(view, 1);
      await nextTick();
      check(view, "Full Local Material Name");
      section(view, 2);
      await nextTick();
      const expectedTeam =
        type === "short" ? "a" : type === "script" ? "b" : "c";
      check(view, `Cloud team ${expectedTeam}`);
      await submit(view);
      expect(view.saveLibraries).toHaveBeenCalledWith({
        linkedSkillIdsByKind: { ...emptySkills(), general: ["cloud:story"] },
        linkedMaterialIdsByKind: {
          ...emptyMaterials(),
          character: ["material"]
        }
      });
      expect(sources.saveTeams).toHaveBeenCalledWith({
        bookId: "book",
        workspaceType: type,
        teamIds: type === "short" ? [] : ["a", expectedTeam]
      });
      expect(view.close).toHaveBeenCalledOnce();
      expect(localSkillRead).not.toHaveBeenCalled();
      expect(loadRuntimeSkills).not.toHaveBeenCalled();
    }
  );
  it("retains unavailable IDs through failure and retry, with explicit removal", async () => {
    syncCatalog.mockRejectedValueOnce(new Error("offline"));
    const view = await mount("short", {
      ...emptySkills(),
      general: ["cloud:gone"]
    });
    expect(
      view
        .nodes()
        .find(({ tag, props }) => tag === "li" && props.title === "cloud:gone")
    ).toBeDefined();
    expect(sources.messages.warning).toHaveBeenCalledOnce();
    expect(
      view
        .nodes()
        .filter(
          ({ tag, props }) =>
            tag === "li" && String(props.class).includes("is-missing")
        )
    ).toHaveLength(0);
    const refresh = byClass(view.nodes(), "book-bindings-error").children.find(
      ({ tag }) => tag === "button"
    )!;
    await activate(refresh);
    await settle();
    expect(syncCatalog).toHaveBeenCalledTimes(2);
    expect(
      view
        .nodes()
        .find(({ tag, props }) => tag === "li" && props.title === "cloud:gone")
        ?.props.class
    ).toContain("is-missing");
    check(view, cloud.name);
    await submit(view);
    expect(
      view.saveLibraries.mock.calls[0]?.[0].linkedSkillIdsByKind.general
    ).toEqual(["cloud:gone", "cloud:story"]);
    expect(loadRuntimeSkills).not.toHaveBeenCalled();
  });
  it("searches cloud tags, preserves purpose when selecting, and never auto selects", async () => {
    const view = await mount();
    expect(
      view
        .nodes()
        .filter(({ tag }) => tag === "input")
        .filter(({ props }) => props.type === "checkbox")
        .every(({ props }) => props.checked === false)
    ).toBe(true);
    const search = byClass(view.nodes(), "book-bindings-search");
    search.value = "craft";
    search.dispatchEvent(new Event("input"));
    await nextTick();
    expect(view.nodes().some(({ props }) => props.title === cloud.name)).toBe(
      true
    );
    const kinds = byClass(
      view.nodes(),
      "book-bindings-kind-tabs"
    ).children.filter(({ tag }) => tag === "button");
    activate(kinds[2]!);
    await nextTick();
    check(view, cloud.name);
    await submit(view);
    expect(view.saveLibraries.mock.calls[0]?.[0].linkedSkillIdsByKind).toEqual({
      ...emptySkills(),
      style: ["cloud:story"]
    });
  });
  it("keeps drafts after library failures and retries only the failed team save after partial success", async () => {
    const view = await mount();
    check(view, cloud.name);
    section(view, 2);
    await nextTick();
    check(view, "Cloud team a");
    sources.saveTeams.mockRejectedValueOnce(new Error("team unavailable"));
    await submit(view);
    expect(view.close).not.toHaveBeenCalled();
    expect(sources.messages.error).toHaveBeenCalledOnce();
    await submit(view);
    expect(view.saveLibraries).toHaveBeenCalledOnce();
    expect(sources.saveTeams).toHaveBeenCalledTimes(2);
    expect(view.close).toHaveBeenCalledOnce();
  });
  it("does not replace edited teams when the catalog updates", async () => {
    const view = await mount();
    section(view, 2);
    await nextTick();
    check(view, "Cloud team a");
    catalog.value = {
      ...catalog.value,
      bookBindings: { book: ["a", "stale"] }
    };
    await settle();
    await submit(view);
    expect(sources.saveTeams.mock.calls[0]?.[0].teamIds).toEqual([]);
  });
  it("confirms abandoning drafts and retains them when returning to editing", async () => {
    const view = await mount();
    check(view, cloud.name);
    await nextTick();
    activate(byClass(view.nodes(), "dialog-close"));
    await nextTick();
    expect(view.close).not.toHaveBeenCalled();
    const keep = byClass(view.nodes(), "dialog-content")
      .children.find(({ props }) => props.class === "dialog-actions")!
      .children.find(({ props }) => props.class === "dialog-secondary-button")!;
    activate(keep);
    await nextTick();
    await submit(view);
    expect(view.saveLibraries).toHaveBeenCalledOnce();
  });
});
