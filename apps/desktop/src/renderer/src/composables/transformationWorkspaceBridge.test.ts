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
  const ports = {
    loadCatalog: vi.fn(async () => undefined),
    loadLongBooks: vi.fn(async () => undefined),
    find: (predicate: (node: ResourceTreeNode) => boolean) =>
      nodes.find(predicate),
    select: vi.fn(async () => undefined),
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
