import { dialog, type BrowserWindow } from "electron";
import { nativeMessages, nativeText } from "./native-i18n";
import type { UpdateService } from "./update-service";

export async function offerStartupUpdate(
  window: BrowserWindow,
  updates: Pick<UpdateService, "check" | "getState" | "download" | "install">,
  isQuitting: () => boolean
): Promise<void> {
  const canPrompt = () =>
    !isQuitting() && !window.isDestroyed() && window.isVisible();
  if (!canPrompt()) return;

  const update = await updates.check();
  const version = update.latestVersion;
  if (
    update.status !== "available" ||
    !update.canDownload ||
    !version ||
    !canPrompt()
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
  if (!canPrompt() || downloaded.latestVersion !== version) return;
  if (downloaded.status === "error") {
    await dialog.showMessageBox(window, {
      type: "warning",
      title: nativeText("updateDownloadFailed"),
      message: nativeText("updateDownloadFailed"),
      ...(downloaded.message ? { detail: downloaded.message } : {})
    });
    return;
  }
  if (downloaded.status !== "downloaded") return;

  const install = await dialog.showMessageBox(window, {
    ...choices,
    title: nativeText("updateReady"),
    message: nativeMessages().updateReadyVersion(version),
    buttons: [nativeText("updateRestartAndInstall"), nativeText("updateLater")]
  });
  if (install.response === 0 && canPrompt()) await updates.install();
}
