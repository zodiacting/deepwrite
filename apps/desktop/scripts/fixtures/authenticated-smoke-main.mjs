import { app, ipcMain } from "electron";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

// This fixture is only launched by the smoke runner with a disposable profile.
// Production authentication and cloud credentials are never replaced on disk.
const profile = process.env.MAOMAOXIEZUO_SMOKE_PROFILE;
if (process.env.MAOMAOXIEZUO_SMOKE !== "1" || !profile) {
  throw new Error("Authenticated smoke requires a disposable test profile.");
}
app.setPath("userData", profile);
app.setName("毛毛写作");

const registerHandler = ipcMain.handle.bind(ipcMain);
ipcMain.handle = (channel, handler) => {
  if (channel === "maomao:auth:getStatus") {
    registerHandler(channel, async () => ({
      success: true,
      data: {
        authenticated: true,
        user: { id: "invalid-smoke-user", username: "Smoke fixture" },
        baseUrl: "https://example.test"
      }
    }));
    return;
  }
  registerHandler(channel, handler);
};

await import(
  pathToFileURL(
    process.env.MAOMAOXIEZUO_SMOKE_ENTRY ?? resolve("out/main/index.js")
  ).href
);
