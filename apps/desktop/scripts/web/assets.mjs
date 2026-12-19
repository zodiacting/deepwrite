import { installBookImageProtocolHandler } from "../../src/main/book-images/protocol.ts";
import { installCoverProtocolHandler } from "../../src/extras/book-identity/cover-protocol.ts";
import { installAppearanceFontProtocolHandler } from "../../src/main/appearance-font-protocol.ts";
export function assetReader(core, appearance) {
  const handlers = new Map();
  const installer = {
    handle: (scheme, callback) => handlers.set(scheme, callback)
  };
  installBookImageProtocolHandler(core, installer);
  installCoverProtocolHandler(core, installer);
  installAppearanceFontProtocolHandler(appearance, installer);
  return async (source) => {
    if (typeof source !== "string" || source.length > 2000)
      throw new Error("无效资源");
    const url = new URL(source);
    const handle = handlers.get(url.protocol.slice(0, -1));
    if (!handle || url.hostname !== "asset") throw new Error("无效资源");
    const response = await handle(new Request(source));
    if (!response.ok) throw new Error("资源不存在");
    return {
      type: response.headers.get("content-type"),
      base64: Buffer.from(await response.arrayBuffer()).toString("base64")
    };
  };
}
