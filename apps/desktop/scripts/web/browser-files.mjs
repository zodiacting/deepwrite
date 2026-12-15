/* global document, FileReader, createImageBitmap */
import { downloadBlob } from "./local-downloads.mjs";
import { projectLimits } from "./project-files.mjs";
import { downloadMethods, uploadMethods } from "./methods.mjs";
const directoryTypes = {
  "long.chooseContinuationImportSource": /\.txt$/i,
  "longBookAnalysis.chooseSource": /\.(txt|md|markdown)$/i,
  "catalog.chooseExternalLibraryEntries": /\.(txt|md|markdown|docx?|pdf)$/i,
  "libraryPackage.chooseSource":
    /(?:\.(txt|md|markdown)|^deepwrite-package\.json)$/i
};
function choose(method, options) {
  const input = document.createElement("input");
  input.type = "file";
  input.multiple = [
    "bookImages.pick",
    "catalog.chooseExternalLibraryEntries",
    "appearance.fonts.install",
    "shortBookAnalysis.chooseSources"
  ].includes(method);
  input.webkitdirectory =
    method === "long.chooseContinuationImportSource" ||
    options === "directory" ||
    options?.sourceKind === "directory";
  if (input.webkitdirectory) input.multiple = true;
  if (!input.webkitdirectory)
    input.accept =
      {
        "longBookAnalysis.chooseSource": ".txt",
        "shortBookAnalysis.chooseSources": ".txt,.md,.markdown",
        "bookImages.pick": ".png,.jpg,.jpeg,.webp",
        "long.importPortable": ".json",
        "long.chooseLegacySyncSource": ".zip",
        "appearance.fonts.install": ".ttf,.otf",
        "libraryPackage.chooseSource": ".zip"
      }[method] || ".txt,.md,.markdown,.doc,.docx,.pdf";
  return new Promise((resolve) => {
    input.oncancel = () => resolve([]);
    input.onchange = () => resolve(Array.from(input.files));
    input.click();
  });
}
async function read(file) {
  const name = file.webkitRelativePath
    ? file.webkitRelativePath.split("/").slice(1).join("/")
    : file.name;
  const base64 = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.readAsDataURL(file);
  });
  return { name, base64 };
}
async function uploadProject(call, items) {
  if (
    !items.length ||
    items.length > projectLimits.files ||
    items.reduce((total, item) => total + item.file.size, 0) >
      projectLimits.bytes
  )
    throw new Error("超过项目导入限制");
  const id = crypto.randomUUID();
  let index = 0;
  let size = 0;
  let parts = [];
  const send = async (final) => {
    const payload = await Promise.all(
      parts.map(async ({ name, file }) => ({ ...(await read(file)), name }))
    );
    parts = [];
    size = 0;
    return call("migration.importProject", [
      { id, index: index++, final, total: items.length },
      payload
    ]);
  };
  for (const item of items) {
    if (item.file.size > 23 * 1024 * 1024)
      throw new Error("单个文件超过导入限制");
    if (
      parts.length &&
      (parts.length >= 500 || size + item.file.size > projectLimits.part)
    )
      await send(false);
    parts.push(item);
    size += item.file.size;
  }
  return send(true);
}
async function rasterize(blob, size) {
  const image = await createImageBitmap(blob);
  try {
    if (
      image.width > 8192 ||
      image.height > 8192 ||
      image.width * image.height > 24000000
    )
      throw new Error("图片尺寸超过限制");
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = size
      ? size.split("x").map(Number)
      : [image.width, image.height];
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("无法生成图片"))),
        "image/png"
      )
    );
  } finally {
    image.close();
  }
}
async function prepareImage(file) {
  if (file.type !== "image/webp" && !/\.webp$/i.test(file.name))
    return read(file);
  const blob = await rasterize(file);
  if (blob.size > 20 * 1024 * 1024) throw new Error("转换后的图片超过 20 MB");
  return read(
    new File([blob], file.name.replace(/\.webp$/i, ".png"), {
      type: "image/png"
    })
  );
}
async function prepareCover(file) {
  if (
    !file ||
    file.size > 20 * 1024 * 1024 ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type)
  )
    throw new Error("请选择 20 MB 以内的 PNG、JPEG 或 WebP 图片");
  const image = await createImageBitmap(file);
  try {
    const factor = Math.min(1, 4096 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    const draw = (ratio, type) => {
      canvas.width = Math.max(1, Math.round(image.width * ratio));
      canvas.height = Math.max(1, Math.round(image.height * ratio));
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL(type, 0.88).split(",")[1];
    };
    const png = draw(factor, "image/png");
    if (!png || png.length > Math.ceil((20 * 1024 * 1024) / 3) * 4)
      throw new Error("封面转换成 PNG 后超过 20 MB");
    return [
      png,
      draw(Math.min(1, 384 / Math.max(image.width, image.height)), "image/jpeg")
    ];
  } finally {
    image.close();
  }
}
export async function fileCall(call, method, args) {
  if (method === "bookIdentity.uploadCover")
    return call(method, [args[0], ...(await prepareCover(args[1]))]);
  if (method === "migration.importProject") return uploadProject(call, args[0]);
  if (uploadMethods.includes(method)) {
    let files = await choose(method, args[0]);
    const folder = files[0]?.webkitRelativePath?.split("/")[0];
    if (folder) {
      const allowed = directoryTypes[method];
      files = files.filter((file) => {
        const [root, ...parts] = file.webkitRelativePath.split("/");
        return (
          root === folder &&
          parts.length &&
          !parts.some((part) =>
            /^(?:\.|__MACOSX$|node_modules$)/i.test(part)
          ) &&
          allowed?.test(file.name)
        );
      });
      if (!files.length) throw new Error("所选目录中没有可导入的文件。");
    }
    if (
      files.length > 1500 ||
      files.reduce((sum, file) => sum + file.size, 0) > 23 * 1024 * 1024
    )
      throw new Error("每批最多上传 1500 个文件、23 MB。");
    const inputs = await Promise.all(
      files.map(method === "bookImages.pick" ? prepareImage : read)
    );
    args.push(folder ? { folder, inputs } : inputs);
  }
  const size = method === "bookIdentity.exportCover" ? args[0].size : null;
  if (size) args[0] = { ...args[0], size: "original" };
  const value = await call(method, args);
  if (!downloadMethods.includes(method) || !value?.download) return value;
  const data = new Blob(
    [Uint8Array.from(atob(value.download.base64), (ch) => ch.charCodeAt(0))],
    { type: "application/octet-stream" }
  );
  downloadBlob(
    value.download.name,
    size && size !== "original" ? await rasterize(data, size) : data
  );
  return value.result;
}
