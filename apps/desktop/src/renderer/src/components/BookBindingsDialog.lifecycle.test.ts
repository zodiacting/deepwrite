// @vitest-environment deepwrite-renderer
import { nextTick } from "vue";
import { describe, expect, it } from "vitest";
import { bookBindingsTarget } from "../stores/bookBindingsDialog";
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
  syncCatalog,
  loaded,
  catalog
} from "./bookBindingsDialog.test-support";

describe("book binding failure and lifecycle handling", () => {
  it("keeps the draft open after a library write fails and retries", async () => {
    const view = await mount();
    check(view, cloud.name);
    view.saveLibraries.mockRejectedValueOnce(new Error("write rejected"));
    await submit(view);
    expect(view.close).not.toHaveBeenCalled();
    expect(sources.messages.success).not.toHaveBeenCalled();
    expect(sources.messages.error).toHaveBeenCalledOnce();
    await submit(view);
    expect(view.saveLibraries).toHaveBeenCalledTimes(2);
    expect(view.close).toHaveBeenCalledOnce();
  });
  it("removes an unavailable cloud ID explicitly while retaining other purposes", async () => {
    const view = await mount("short", {
      ...emptySkills(),
      general: ["cloud:gone"],
      style: ["cloud:keep"]
    });
    check(view, "cloud:gone");
    await submit(view);
    expect(view.saveLibraries.mock.calls[0]?.[0].linkedSkillIdsByKind).toEqual({
      ...emptySkills(),
      style: ["cloud:keep"]
    });
  });
  it("treats moving the same cloud ID to another purpose as a change", async () => {
    const initial = { ...emptySkills(), general: ["cloud:story"] };
    const view = await mount("short", initial);
    check(view, cloud.name);
    const tabs = byClass(
      view.nodes(),
      "book-bindings-kind-tabs"
    ).children.filter(({ tag }) => tag === "button");
    activate(tabs[1]!);
    await nextTick();
    check(view, cloud.name);
    await submit(view);
    expect(view.saveLibraries.mock.calls[0]?.[0].linkedSkillIdsByKind).toEqual({
      ...emptySkills(),
      plot: ["cloud:story"]
    });
    expect(initial.general).toEqual(["cloud:story"]);
  });
  it("selects local material groups without changing cloud selections", async () => {
    const view = await mount("short", {
      ...emptySkills(),
      style: ["cloud:keep"]
    });
    section(view, 1);
    await nextTick();
    const group = byClass(view.nodes(), "book-bindings-groups").children.find(
      ({ tag }) => tag === "button"
    )!;
    activate(group);
    await submit(view);
    expect(view.saveLibraries.mock.calls[0]?.[0]).toMatchObject({
      linkedSkillIdsByKind: { style: ["cloud:keep"] },
      linkedMaterialIdsByKind: { character: ["material"] }
    });
  });
  it("shows retained bindings immediately while cloud catalog loading is pending", async () => {
    let resolve!: (value: unknown) => void;
    syncCatalog.mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      })
    );
    const view = await mount("short", {
      ...emptySkills(),
      general: ["cloud:gone"]
    });
    expect(
      view
        .nodes()
        .some(({ tag, props }) => tag === "li" && props.title === "cloud:gone")
    ).toBe(true);
    expect(
      view.nodes().find(({ props }) => props.type === "checkbox")?.props
        .disabled
    ).toBe(true);
    resolve({ items: [cloud] });
    await settle();
    expect(
      view.nodes().find(({ props }) => props.type === "checkbox")?.props
        .disabled
    ).toBe(false);
    expect(view.saveLibraries).not.toHaveBeenCalled();
  });
  it("initializes a delayed cloud team catalog once without saving it", async () => {
    loaded.value = false;
    catalog.value = { ...catalog.value, teams: [], bookBindings: {} };
    const view = await mount();
    section(view, 2);
    await nextTick();
    catalog.value = {
      ...catalog.value,
      teams: [{ id: "late", name: "Late cloud team", workspaceType: "short" }],
      bookBindings: { book: ["late"] }
    };
    loaded.value = true;
    await settle();
    expect(
      view
        .nodes()
        .find(
          ({ tag, props }) => tag === "li" && props.title === "Late cloud team"
        )
    ).toBeDefined();
    expect(sources.saveTeams).not.toHaveBeenCalled();
  });
  it("does not save teams or close another target after the target is replaced during a save", async () => {
    const view = await mount();
    check(view, cloud.name);
    section(view, 2);
    await nextTick();
    check(view, "Cloud team a");
    let resolve!: () => void;
    view.saveLibraries.mockImplementationOnce(
      () =>
        new Promise<void>((done) => {
          resolve = done;
        })
    );
    const saving = submit(view);
    await nextTick();
    bookBindingsTarget.value = {
      ...bookBindingsTarget.value!,
      bookId: "other"
    };
    resolve();
    await saving;
    expect(sources.saveTeams).not.toHaveBeenCalled();
    expect(view.close).not.toHaveBeenCalled();
    expect(sources.messages.success).not.toHaveBeenCalled();
  });
});
