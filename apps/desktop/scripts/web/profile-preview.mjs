/* global Worker */
// Filter at the boundary: login, model configuration and the original SQLite file never reach RPC.
export async function previewProfile(all) {
  const files = all.filter((file) =>
    /(?:^|\/)(?:renderer-state\/conversations\.sqlite(?:-wal)?|config\/(?:general-settings|appearance|workspace-agents(?:-script)?|long-workspace-agents|library-agents)\.json)$/.test(
      file.webkitRelativePath
    )
  );
  if (!files.length) return { files: [], failed: false };
  const worker = new Worker(new URL("./profile-worker.mjs", import.meta.url), {
    type: "module"
  });
  return new Promise((resolve) => {
    const finish = (result) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(result);
    };
    const fail = () => finish({ files: [], failed: true });
    const timer = setTimeout(fail, 120000);
    worker.onerror = fail;
    worker.onmessageerror = fail;
    worker.onmessage = (event) => finish(event.data);
    worker.postMessage(files);
  });
}
