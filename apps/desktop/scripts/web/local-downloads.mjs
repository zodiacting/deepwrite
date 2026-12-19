/* global document */
export function downloadBlob(name, blob) {
  const link = document.createElement("a");
  link.download = name;
  const url = URL.createObjectURL(blob);
  link.href = url;
  try {
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}
// Keep the existing capture/JSON serializer and its retry contract. Only the current tab sees the bytes.
export function conversationDownload(download = downloadBlob) {
  let active, finished;
  return {
    async begin({ nonce, suggestedName }) {
      if (active && active.nonce !== nonce) throw new Error("请先完成当前导出");
      active ??= {
        nonce,
        token: crypto.randomUUID(),
        fileName: suggestedName
          .replace(/[\\/:\x00-\x1f]/g, "_")
          .replace(/(?:\.json)?$/i, ".json"),
        parts: [],
        bytes: 0
      };
      return { canceled: false, token: active.token };
    },
    async append({ token, seq, text }) {
      if (
        !active ||
        active.token !== token ||
        typeof text !== "string" ||
        !text
      )
        throw new Error("导出已结束");
      const { parts } = active;
      if (seq === parts.length) {
        const size = new Blob([text]).size;
        if (size > 1048576 || size + active.bytes > 64 * 1048576)
          throw new Error("对话导出大小超过限制");
        parts.push(text);
        active.bytes += size;
      } else if (seq !== parts.length - 1 || parts[seq] !== text)
        throw new Error("会话分块顺序错误");
      return { nextSeq: parts.length, bytes: active.bytes };
    },
    async finish({ token, seq }) {
      if (finished?.token === token && finished?.seq === seq)
        return finished.result;
      if (
        !active ||
        active.token !== token ||
        !seq ||
        active.parts.length !== seq
      )
        throw new Error("对话导出未完成");
      const { fileName, bytes } = active;
      download(
        fileName,
        new Blob(active.parts, { type: "application/json;charset=utf-8" })
      );
      finished = { token, seq, result: { fileName, bytes } };
      active = undefined;
      return finished.result;
    },
    async cancel({ token }) {
      if (active?.token === token) active = undefined;
    }
  };
}
export function browserDiagnostics(build, pending, suspended) {
  const fileName = "writing-diagnostics.json";
  const report = {
    platform: "web",
    build,
    createdAt: new Date().toISOString(),
    online: navigator.onLine,
    language: document.documentElement.lang,
    pending,
    suspended
  };
  downloadBlob(
    fileName,
    new Blob([JSON.stringify(report, null, 2)], { type: "application/json" })
  );
  return { canceled: false, fileName };
}
