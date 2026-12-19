import { readFile, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { workerData } from "node:worker_threads";
import { LongProjectManifestSchema } from "@maomaoxiezuo/contracts";
import {
  FolderCatalogProjectManifestSchema,
  FolderCatalogStore
} from "../../src/utilities/folder-catalog-store.ts";
import { LongWorkspaceService } from "../../src/utilities/long-workspace-service.ts";
import { workspaceParentForKind } from "../../src/extras/cloud-backup/apply.ts";
import { detachedProjects } from "./personal-archive.mjs";
import { files } from "./platform.mjs";

// Only an individual project is accepted. Never restore host registries or absolute paths.
export async function importProject() {
  const { directory } = files.getStore();
  const raw = JSON.parse(
    await readFile(join(directory, "deepwrite.json"), "utf8")
  );
  const long = raw.kind === "deepwrite.long-book";
  const manifest = (
    long ? LongProjectManifestSchema : FolderCatalogProjectManifestSchema
  ).parse(raw);
  const kind = manifest.kind.slice("deepwrite.".length);
  const userDataPath = workerData.directory;
  const registry = join(
    userDataPath,
    long ? "long-project-registry.json" : "catalog-registry.json"
  );
  const registrations = async () => {
    try {
      return JSON.parse(await readFile(registry, "utf8")).projects;
    } catch (error) {
      if (error.code === "ENOENT") return [];
      throw error;
    }
  };
  const existing = (await registrations()).find(
    (item) => (long ? item.bookId : item.id) === manifest.id
  );
  if (existing) return { status: "skipped", id: manifest.id };
  if ((await detachedProjects()).some((item) => item.id === manifest.id))
    throw new Error("同编号作品已移出列表，请先重新打开。");
  const root = workspaceParentForKind(join(userDataPath, "workspace"), kind);
  const target = join(root, randomUUID());
  await rename(directory, target);
  try {
    if (long)
      await new LongWorkspaceService({ userDataPath }).openAtPath(target);
    else
      await new FolderCatalogStore({ userDataPath }).openCatalogProject(
        target,
        kind
      );
    return { status: "imported", id: manifest.id };
  } catch (error) {
    // Never remove a project already published by Core, including on a failed acknowledgement.
    if (
      !(await registrations()).some((item) => item.projectDirectory === target)
    )
      await rm(target, { recursive: true, force: true });
    throw error;
  }
}
