import { projectLimits, projectFile } from "./project-files.mjs";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  writeFile
} from "node:fs/promises";
import { basename, dirname, join, relative, sep } from "node:path";
import { workerData } from "node:worker_threads";
import { files } from "./platform.mjs";
import { createZip } from "../../src/main/zip-writer.ts";
import { uploadMethods, downloadMethods } from "./methods.mjs";

const staging = join(workerData.directory, "transfers");
const retained = new Set([
  "long.chooseContinuationImportSource",
  "long.chooseLegacySyncSource",
  "libraryPackage.chooseSource"
]);
async function clean() {
  await mkdir(staging, { recursive: true, mode: 0o700 });
  for (const file of await readdir(staging)) {
    const path = join(staging, file);
    if ((await stat(path).catch(() => null))?.mtimeMs < Date.now() - 35 * 60000)
      await rm(path, { force: true, recursive: true });
  }
}
await clean();
setInterval(() => void clean().catch(() => {}), 300000).unref();
async function stage(directory, list) {
  if (!Array.isArray(list) || list.length > 1500)
    throw new Error("上传文件数量超限");
  const paths = [];
  let size = 0;
  for (const { name, base64 } of list) {
    if (
      typeof name !== "string" ||
      name.length > 512 ||
      name.split("/").length > 16 ||
      name
        .split("/")
        .some(
          (part) =>
            !part ||
            part === "." ||
            part === ".." ||
            /[\\:\x00-\x1f]/.test(part)
        )
    )
      throw new Error("文件名不合法");
    if (
      typeof base64 !== "string" ||
      (size += base64.length) > 32 * 1024 * 1024
    )
      throw new Error("上传内容过大");
    const path = join(directory, name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, Buffer.from(base64, "base64"), { flag: "wx" });
    paths.push(path);
  }
  return paths;
}
async function download(directory, result) {
  if (
    result?.status !== "saved" &&
    !result?.filePath &&
    !result?.path &&
    !result?.directoryPath
  )
    return result;
  const entries = [];
  let total = 0;
  for (const item of await readdir(directory, {
    recursive: true,
    withFileTypes: true
  })) {
    if (!item.isFile()) continue;
    const path = join(item.parentPath, item.name);
    if ((total += (await stat(path)).size) > 40 * 1024 * 1024)
      throw new Error("导出内容过大，请分批导出");
    entries.push({
      name: relative(directory, path).split(sep).join("/"),
      data: await readFile(path)
    });
  }
  if (!entries.length) throw new Error("未生成下载文件");
  const single = entries.length === 1 && !entries[0].name.includes("/");
  const name = single
    ? entries[0].name
    : basename(result.directoryPath || result.filePath || "作品") + ".zip";
  const data = single ? entries[0].data : createZip(entries);
  return {
    result: {
      ...result,
      ...(result.path ? { path: name } : {}),
      ...(result.filePath ? { filePath: name } : {}),
      ...(result.directoryPath ? { directoryPath: name } : {})
    },
    download: { name, base64: data.toString("base64") }
  };
}
let current;
const previews = new Map();
async function releasePreview(id) {
  const entry = previews.get(id);
  if (!entry) return;
  previews.delete(id);
  await rm(entry.directory, { recursive: true, force: true }).catch(() => {});
}
export const hasPendingImport = () =>
  Boolean(current && current.expires > Date.now()) ||
  [...previews.values()].some((item) => item.expires > Date.now());
// One unfinished upload per account. Never publish a partial project or accept a client directory.
async function projectPart(args, invoke) {
  const [meta, list] = args;
  if (
    !meta ||
    typeof meta.id !== "string" ||
    !/^[-a-f0-9]{36}$/.test(meta.id) ||
    !Number.isInteger(meta.index) ||
    typeof meta.final !== "boolean" ||
    !Number.isInteger(meta.total) ||
    meta.total < 1 ||
    meta.total > projectLimits.files ||
    !Array.isArray(list) ||
    !list.length
  )
    throw new Error("无效导入批次");
  if (meta.index === 0) {
    if (hasPendingImport() && current.id === meta.id)
      throw new Error("请勿重复上传");
    if (current) await rm(current.directory, { recursive: true, force: true });
    current = {
      id: meta.id,
      index: 0,
      total: meta.total,
      count: 0,
      bytes: 0,
      directory: await mkdtemp(join(staging, "task-")),
      expires: Date.now() + 300000
    };
  }
  if (
    !current ||
    current.expires <= Date.now() ||
    meta.id !== current.id ||
    meta.index !== current.index ||
    current.total !== meta.total
  )
    throw new Error("批次失效，请重新选择文件");
  const { directory } = current;
  try {
    if (list.some((f) => !projectFile(f?.name)))
      throw new Error("包含非作品文件");
    const inputs = await stage(directory, list);
    for (const path of inputs) current.bytes += (await stat(path)).size;
    current.count += inputs.length;
    if (
      current.bytes > projectLimits.bytes ||
      current.count > current.total ||
      meta.final !== (current.count === current.total)
    )
      throw new Error("上传清单与实际文件不一致");
    if (meta.final)
      return await files.run({ directory, inputs, upload: true }, () =>
        invoke()
      );
    current.index++;
    current.expires = Date.now() + 300000;
    return { status: "staged", count: current.count };
  } catch (error) {
    current = undefined;
    throw error;
  } finally {
    if (meta.final || !current) {
      current = undefined;
      await rm(directory, { force: true, recursive: true });
    }
  }
}
export async function transfer(method, args, invoke) {
  if (method === "migration.importProject" && args.length === 2)
    return projectPart(args, invoke);
  if (
    method === "migration.importProject" &&
    (args.length !== 1 ||
      !Array.isArray(args[0]) ||
      args[0].some((f) => !projectFile(f?.name)))
  )
    throw new Error("项目文件无效");
  const upload = uploadMethods.includes(method);
  if (!upload && !downloadMethods.includes(method)) {
    const result = await invoke(...args);
    if (
      [
        "long.importContinuation",
        "long.applyLegacySync",
        "libraryPackage.importPackage",
        "libraryPackage.discardPreview"
      ].includes(method)
    )
      await releasePreview(args[0]?.previewId);
    return result;
  }
  const directory = await mkdtemp(join(staging, "task-"));
  let retain = false;
  try {
    const payload = upload ? args.pop() : [];
    let source = directory;
    if (!Array.isArray(payload)) {
      const name = payload?.folder;
      if (
        typeof name !== "string" ||
        !name ||
        name.length > 255 ||
        /^\.{1,2}$|[\\/:\x00-\x1f]/.test(name)
      )
        throw new Error("目录名不合法");
      source = join(directory, name);
    }
    const inputs = await stage(
      source,
      Array.isArray(payload) ? payload : payload.inputs
    );
    const result = await files.run({ directory: source, inputs, upload }, () =>
      invoke(...args)
    );
    retain = retained.has(method) && Boolean(result?.previewId);
    if (retain) {
      for (const [id, entry] of previews)
        if (entry.method === method) await releasePreview(id);
      previews.set(result.previewId, {
        method,
        directory,
        expires: Date.parse(result.expiresAt) || Date.now() + 1800000
      });
    }
    return upload ? result : await download(directory, result);
  } finally {
    if (!retain) await rm(directory, { force: true, recursive: true });
  }
}
