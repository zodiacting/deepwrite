import { ipcMain } from "electron";
import { maomaoAuthService } from "../services/maomaoAuthService";
import { describeMaomaoAuthError } from "../services/maomao-auth-error";
import { maomaoCloudSkillService } from "../services/maomaoCloudSkillService";
import { maomaoWritingModelService } from "../services/maomaoWritingModelService";

export function initMaomaoAuthBridge(): void {
  ipcMain.handle("maomao:auth:getStatus", async () => {
    try {
      return {
        success: true,
        data: await maomaoAuthService.getStatus()
      };
    } catch (error) {
      return {
        success: false,
        msg: describeMaomaoAuthError(error)
      };
    }
  });

  ipcMain.handle(
    "maomao:auth:login",
    async (
      _event,
      { username, password }: { username: string; password: string }
    ) => {
      try {
        const status = await maomaoAuthService.login(username, password);
        maomaoCloudSkillService.invalidateRuntimeCache();
        maomaoWritingModelService.invalidate();
        return {
          success: true,
          data: status
        };
      } catch (error) {
        return {
          success: false,
          msg: describeMaomaoAuthError(error)
        };
      }
    }
  );

  ipcMain.handle("maomao:auth:logout", async () => {
    try {
      await maomaoAuthService.logout();
      maomaoCloudSkillService.invalidateRuntimeCache();
      maomaoWritingModelService.invalidate();
      return { success: true };
    } catch (error) {
      return {
        success: false,
        msg: describeMaomaoAuthError(error)
      };
    }
  });
}
