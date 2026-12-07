import { dialog, type BrowserWindow } from "electron";
import { nativeMessages, nativeText } from "./native-i18n";
import type { UpdateService } from "./update-service";

function waitForPromptWindow(
  window: BrowserWindow,
  isQuitting: () => boolean
): Promise<boolean> {
  const isClosed = () => isQuitting() || window.isDestroyed();
  const isShowing = () => window.isVisible() && !window.isMinimized();
  if (isClosed()) return Promise.resolve(false);
  if (isShowing()) return Promise.resolve(true);

  return new Promise((resolve) => {
    const finish = (visible: boolean): void => {
      window.removeListener("show", onShown);
      window.removeListener("restore", onShown);
      window.removeListener("focus", onShown);
      window.removeListener("closed", onClosed);
      resolve(visible);
    };
    const onShown = (): void => {
      if (isClosed()) finish(false);
      else if (isShowing()) finish(true);
    };
    const onClosed = (): void => finish(false);
    window.on("show", onShown);
    window.on("restore", onShown);
    // macOS can emit focus without another show event when reopening a window.
    window.on("focus", onShown);
    window.once("closed", onClosed);
  });
}

export async function offerStartupUpdate(
  window: BrowserWindow,
  updates: Pick<UpdateService, "check" | "getState" | "download" | "install">,
  isQuitting: () => boolean
): Promise<void> {
  const canPrompt = () =>
    !isQuitting() &&
    !window.isDestroyed() &&
    window.isVisible() &&
    !window.isMinimized();
  if (isQuitting() || window.isDestroyed()) return;

  const checked = await updates.check();
  const version = checked.latestVersion;
  if (checked.status !== "available" || !checked.canDownload || !version)
    return;
  if (!(await waitForPromptWindow(window, isQuitting)) || !canPrompt()) return;

  const update = updates.getState();
  if (
    update.status !== "available" ||
    !update.canDownload ||
    update.latestVersion !== version
  )
    return;

  const choices = {
    type: "info",
    defaultId: 1,
    cancelId: 1,
    noLink: true
  } as const;
  const { response } = await dialog.showMessageBox(window, {
    ...choices,
    title: nativeText("updateAvailable"),
    message: nativeMessages().updateAvailableVersion(version),
    detail: update.releaseNotes.slice(0, 3).join("\n"),
    buttons: [nativeText("updateNow"), nativeText("updateLater")]
  });
  if (response !== 0 || !canPrompt()) return;

  const current = updates.getState();
  if (
    current.status !== "available" ||
    !current.canDownload ||
    current.latestVersion !== version
  )
    return;

  const downloaded = await updates.download();
  if (
    downloaded.latestVersion !== version ||
    (downloaded.status !== "downloaded" && downloaded.status !== "error")
  )
    return;
  if (!(await waitForPromptWindow(window, isQuitting)) || !canPrompt()) return;

  const afterDownload = updates.getState();
  if (
    afterDownload.latestVersion !== version ||
    afterDownload.status !== downloaded.status
  )
    return;
  if (afterDownload.status === "error") {
    await dialog.showMessageBox(window, {
      type: "warning",
      title: nativeText("updateDownloadFailed"),
      message: nativeText("updateDownloadFailed"),
      ...(afterDownload.message ? { detail: afterDownload.message } : {})
    });
    return;
  }

  const install = await dialog.showMessageBox(window, {
    ...choices,
    title: nativeText("updateReady"),
    message: nativeMessages().updateReadyVersion(version),
    buttons: [nativeText("updateRestartAndInstall"), nativeText("updateLater")]
  });
  if (install.response !== 0 || !canPrompt()) return;

  const ready = updates.getState();
  if (ready.status === "downloaded" && ready.latestVersion === version)
    await updates.install();
}
