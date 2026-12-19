import { createHash } from "node:crypto";
import { workerData } from "node:worker_threads";
import {
  copyFile,
  lstat,
  mkdir,
  readFile,
  readdir,
  realpath
} from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { files } from "./platform.mjs";
import { projectFile } from "./project-files.mjs";
import { exportProfile } from "./profile-output.mjs";
import { FolderCatalogStore } from "../../src/utilities/folder-catalog-store.ts";
import { LongWorkspaceService } from "../../src/utilities/long-workspace-service.ts";
const userDataPath = workerData.directory;
const workspace = join(userDataPath, "workspace");
// Never take a directory, account ID, registry path, or archive path from the caller.
async function projects() {
  const result = [];
  const registered = new Set();
  for (const registry of [
    "catalog-registry.json",
    "long-project-registry.json"
  ]) {
    const raw = await readFile(join(userDataPath, registry), "utf8").catch(
      (error) => {
        if (error.code !== "ENOENT") throw error;
      }
    );
    if (raw)
      for (const project of JSON.parse(raw).projects)
        registered.add(project.projectDirectory);
  }
  for (const group of [
    "books",
    "materials",
    "material-groups",
    "skills",
    "skill-groups"
  ]) {
    const parent = join(workspace, group);
    if ((await realpath(parent)) !== parent) throw new Error("工作区路径无效");
    for (const entry of await readdir(parent, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
      const path = join(parent, entry.name),
        manifest = join(path, "deepwrite.json");
      const info = await lstat(manifest).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      });
      if (!info) continue;
      if (!info.isFile() || info.size > 8 * 1048576)
        throw new Error("作品清单异常");
      const data = JSON.parse(await readFile(manifest, "utf8"));
      const key = createHash("sha256")
        .update(relative(workspace, path))
        .update("\0")
        .update(data.id)
        .digest("hex");
      result.push({
        path,
        id: data.id,
        key,
        registered: registered.has(path),
        kind: data.kind.slice("deepwrite.".length),
        title: data.title || data.name || data.id
      });
    }
  }
  return result;
}
export async function detachedProjects() {
  return (await projects())
    .filter((p) => !p.registered)
    .map(({ key, title, id }) => ({ key, title, id }));
}
export async function restoreProject(key) {
  const project = (await projects()).find(
    (p) => !p.registered && p.key === key
  );
  if (!project) throw new Error("未找到已移出的项目");
  if (project.kind === "long-book")
    await new LongWorkspaceService({ userDataPath }).openAtPath(project.path);
  else
    await new FolderCatalogStore({ userDataPath }).openCatalogProject(
      project.path,
      project.kind
    );
  return { status: "restored" };
}
export async function exportWorkspace() {
  const { directory } = files.getStore();
  const output = join(directory, "毛毛写作备份");
  const profile = join(output, "profile");
  await mkdir(profile, { recursive: true });
  let remaining = 40 * 1048576,
    count = 0,
    index = 0;
  for (const project of await projects()) {
    const base = join(output, `project-${++index}`);
    for (const file of await readdir(project.path, {
      recursive: true,
      withFileTypes: true
    })) {
      if (!file.isFile()) continue;
      const path = join(file.parentPath, file.name);
      const name = relative(project.path, path).split(sep).join("/");
      if (!projectFile(name)) continue;
      const size = (await lstat(path)).size;
      if ((remaining -= size) < 0 || size > 23 * 1048576 || ++count > 60000)
        throw new Error("作品超出备份限制，请按作品分别导出。");
      const target = join(base, name);
      await mkdir(dirname(target), { recursive: true });
      await copyFile(path, target);
    }
  }
  const profiles = await exportProfile(userDataPath, profile, remaining);
  if (!profiles && !count) throw new Error("暂时没有可下载的作品或设置。");
  return { status: "saved", directoryPath: output };
}
