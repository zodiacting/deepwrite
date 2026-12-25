import { expect, it, vi } from "vitest";
import type { TransformationTarget } from "@maomaoxiezuo/contracts/renderer";
import type { ResourceTreeNode } from "../types/workspace";
import { createTransformationWorkspaceBridge } from "./transformationWorkspaceBridge";

function fixture() {
  const longNode = {
    id: "long-book:long_fixture",
    catalogNodeType: "long-book",
    longBookId: "long_fixture"
  } as ResourceTreeNode;
  const scriptDocument = {
    id: "episode_fixture",
    catalogNodeType: "document",
    workspaceType: "script"
  } as ResourceTreeNode;
  const scriptRoot = {
    id: "script_fixture",
    catalogNodeType: "book",
    workspaceType: "script",
    children: [{ id: "empty_directory", children: [] }, scriptDocument]
  } as ResourceTreeNode;
  const nodes = [longNode, scriptRoot];
  let generation = 0;
  const ports = {
    reserveNavigation: () => {
      const current = ++generation;
      return () => current === generation;
    },
    loadCatalog: vi.fn(async () => true),
    loadLongBooks: vi.fn(async () => undefined),
    find: (predicate: (node: ResourceTreeNode) => boolean) =>
      nodes.find(predicate),
    select: vi.fn(async () => true),
    documentForResourceId: (id: string) =>
      id === scriptDocument.id ? { id } : undefined,
    unavailable: vi.fn()
  };
  return {
    ports,
    scriptDocument,
    bridge: createTransformationWorkspaceBridge(ports)
  };
}

it("opens transformed long books and script projects through their normal workspace nodes", async () => {
  const { ports, scriptDocument, bridge } = fixture();
  await bridge.openTarget({
    kind: "long",
    bookId: "long_fixture",
    title: "改编长篇"
  } satisfies TransformationTarget);
  expect(ports.loadLongBooks).toHaveBeenCalledOnce();
  expect(ports.select).toHaveBeenLastCalledWith(
    expect.objectContaining({ longBookId: "long_fixture" })
  );

  await bridge.openTarget({
    kind: "script",
    bookId: "script_fixture",
    title: "改编剧本"
  } satisfies TransformationTarget);
  expect(ports.loadCatalog).toHaveBeenCalledOnce();
  expect(ports.select).toHaveBeenLastCalledWith(scriptDocument);
  expect(ports.unavailable).not.toHaveBeenCalled();
});

it("reports a missing destination rather than selecting an unrelated project", async () => {
  const { ports, bridge } = fixture();
  await bridge.openTarget({
    kind: "script",
    bookId: "deleted_script",
    title: "已删除剧本"
  } satisfies TransformationTarget);
  expect(ports.select).not.toHaveBeenCalled();
  expect(ports.unavailable).toHaveBeenCalledOnce();
});

it("skips only a projected empty starter on entry and honors an explicit return to it", async () => {
  const { ports } = fixture();
  const root = ports.find((n) => n.id === "script_fixture")!;
  root.children = [
    {
      id: "starter",
      label: "第一集（空白稿）",
      expertSectionId: "one",
      emptyStarter: true
    },
    { id: "saved", label: "第1集 雨夜", expertSectionId: "two" }
  ];
  const bridge = createTransformationWorkspaceBridge({
    ...ports,
    previous: vi
      .fn()
      .mockReturnValueOnce(undefined)
      .mockReturnValue({ id: "starter", fileKind: "body" }),
    documentForResourceId: (id) => ({ id })
  });
  const target = {
    kind: "script" as const,
    bookId: root.id,
    title: "关联剧本"
  };
  await bridge.openTarget(target);
  expect(ports.select).toHaveBeenLastCalledWith(root.children[1]);
  await bridge.openTarget(target);
  expect(ports.select).toHaveBeenLastCalledWith(root.children[0], "body");
});

it("resumes a script's saved episode tab, never a readable fusion node or a different work", async () => {
  const { ports } = fixture();
  const root = ports.find((n) => n.id === "script_fixture")!;
  root.children = [
    { id: "fusion", label: "融梗编排", bookPlotFusionView: true },
    { id: "outline", label: "大纲" },
    { id: "one", label: "第一集", expertSectionId: "one" },
    { id: "two", label: "第二集", expertSectionId: "two" }
  ];
  const previous = vi
    .fn()
    .mockReturnValueOnce({ id: "two", fileKind: "character-state" })
    .mockReturnValue({ id: "deleted" });
  const bridge = createTransformationWorkspaceBridge({
    ...ports,
    previous,
    documentForResourceId: (id) => ({ id, catalogDocumentId: id })
  });
  const target = {
    kind: "script" as const,
    bookId: root.id,
    title: "关联剧本"
  };
  await bridge.openTarget(target);
  expect(ports.select).toHaveBeenLastCalledWith(
    root.children[3],
    "character-state"
  );
  await bridge.openTarget(target);
  expect(ports.select).toHaveBeenLastCalledWith(root.children[2]);
  await bridge.openTarget(target, "outline");
  expect(ports.select).toHaveBeenLastCalledWith(root.children[1]);
  root.children.splice(2);
  await bridge.openTarget(target);
  expect(ports.select).toHaveBeenLastCalledWith(root.children[1]);
});

it("does not let a slow catalog steal a later navigation or select from a failed refresh", async () => {
  const { bridge, ports } = fixture();
  const target = {
    kind: "script" as const,
    bookId: "script_fixture",
    title: "关联剧本"
  };
  const stale = bridge.openTarget(target);
  ports.reserveNavigation(); // A newer sidebar action before the refresh resolves.
  expect(await stale).toBe(false);
  ports.loadCatalog.mockResolvedValueOnce(false);
  expect(await bridge.openTarget(target)).toBe(false);
  const slowLong = bridge.openTarget({
    kind: "long",
    bookId: "long_fixture",
    title: "长篇"
  });
  const latest = bridge.openTarget(target);
  expect(await slowLong).toBe(false);
  expect(await latest).toBe(true);
  expect(ports.select).toHaveBeenCalledOnce();
  expect(ports.unavailable).not.toHaveBeenCalled();
});
