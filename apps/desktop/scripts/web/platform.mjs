/* global __WRITING_VERSION__ */
import { PNG } from "pngjs";
import jpeg from "jpeg-js";
import { encodedImageSize } from "../../src/main/book-images/dimensions.ts";
import { workerData } from "node:worker_threads";
import { AsyncLocalStorage } from "node:async_hooks";
import { basename, join } from "node:path";
import { mkdir } from "node:fs/promises";
export const app = {
  getPath(name) {
    if (name === "userData") return workerData.directory;
    throw new Error("Unsupported path");
  },
  getVersion: () => __WRITING_VERSION__,
  isReady: () => false
};
export const safeStorage = { isEncryptionAvailable: () => false };
export const session = {},
  utilityProcess = {},
  net = {
    fetch: () => {
      throw new Error("Only the cloud writing gateway is enabled");
    }
  };
export const files = new AsyncLocalStorage();
export const dialog = {
  async showSaveDialog(...params) {
    const request = files.getStore();
    const options = params.at(-1);
    const filename = basename(options.defaultPath || "export.txt").replace(
      /[\\/\x00-\x1f]/g,
      "_"
    );
    if (!request?.directory || /^\.{1,2}$/.test(filename))
      throw new Error("Invalid download");
    await mkdir(request.directory, { recursive: true });
    return { canceled: false, filePath: join(request.directory, filename) };
  },
  async showOpenDialog(...params) {
    const request = files.getStore();
    if (!request?.directory) throw new Error("请先选择文件");
    const options = params.at(-1);
    if (request.upload && !request.inputs.length)
      return { canceled: true, filePaths: [] };
    if (options.properties?.includes("openDirectory")) {
      await mkdir(request.directory, { recursive: true });
      return { canceled: false, filePaths: [request.directory] };
    }
    if (!request.inputs.length) throw new Error("请先上传文件");
    return { canceled: false, filePaths: request.inputs };
  }
};
const handlers = new Map();
export const ipcMain = {
  handle: (channel, handle) => handlers.set(channel, handle)
};
export const ipcRenderer = {
  invoke(channel, ...args) {
    const handle = handlers.get(channel);
    if (!handle) throw new Error("Web 通道未启用");
    return handle(null, ...args);
  }
};
export let api;
export const contextBridge = {
  exposeInMainWorld(key, value) {
    if (key === "maomaoxiezuo") api = value;
  }
};
export const nativeImage = {
  createFromBuffer(bytes) {
    const png = bytes[0] === 137;
    const size = encodedImageSize(bytes, png ? "image/png" : "image/jpeg");
    if (
      !size ||
      size.width < 1 ||
      size.height < 1 ||
      Math.max(size.width, size.height) > 8192 ||
      size.width * size.height > 24000000
    )
      throw new Error("图片尺寸超限或无法识别");
    const image = png
      ? PNG.sync.read(bytes, { checkCRC: true })
      : jpeg.decode(bytes, {
          maxResolutionInMP: 24,
          maxMemoryUsageInMB: 256,
          tolerantDecoding: false
        });
    if (image.width !== size.width || image.height !== size.height)
      throw new Error("图片尺寸不一致");
    return {
      isEmpty: () => !image.data?.length,
      getSize: () => size,
      toPNG: () => PNG.sync.write(image)
    };
  }
};
export class BrowserWindow {
  constructor() {
    throw new Error("当前操作需要浏览器上传。");
  }
}
export const protocol = {};
