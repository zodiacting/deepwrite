import { app } from "electron";
import path from "node:path";

const ROOT_SEGMENTS = ["毛毛写作", "番茄资料"];

/** 下载资料默认放在「文稿/毛毛写作/番茄资料」，方便用户直接取用。 */
export function fanqieRootDir(): string {
  const documents = app.getPath("documents");
  const base = documents || app.getPath("userData");
  return path.join(base, ...ROOT_SEGMENTS);
}
