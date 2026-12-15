import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import { exportProfile } from "./profile-output.mjs";
const [, , source, output] = process.argv;
if (!source || !output || !existsSync(resolve(source)))
  throw new Error("请指定已退出桌面版的用户数据目录和一个全新的导出目录。");
const profile = resolve(source),
  destination = resolve(output);
const database = join(profile, "renderer-state", "conversations.sqlite");
if (!existsSync(database) && !existsSync(join(profile, "config")))
  throw new Error("未找到写作用户数据。");
await mkdir(destination, { mode: 0o700 });
const exported = await exportProfile(profile, destination);
console.log(
  `导出了 ${exported} 个会话和设置文件。文件含私人创作内容，请妥善保管。`
);
