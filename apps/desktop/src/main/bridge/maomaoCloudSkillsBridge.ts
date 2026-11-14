import { ipcMain } from "electron";
import {
  CloudSkillCatalogSchema,
  CLOUD_WRITING_DEFAULTS_ID,
  CloudSkillDiscoverySchema,
  CloudSkillSelectionSchema
} from "@maomaoxiezuo/contracts";
import { maomaoCloudSkillService } from "../services/maomaoCloudSkillService";

function publicCatalog(
  catalog: import("@maomaoxiezuo/contracts").CloudSkillCatalog
) {
  const items = catalog.items.filter(
    (item) => item.skillId !== CLOUD_WRITING_DEFAULTS_ID
  );
  return CloudSkillCatalogSchema.parse({ ...catalog, items, skills: items });
}

export function initMaomaoCloudSkillsBridge(): void {
  ipcMain.handle("maomaoCloudSkills:listCatalog", async () =>
    publicCatalog(await maomaoCloudSkillService.listCatalog())
  );
  ipcMain.handle("maomaoCloudSkills:syncCatalog", async () =>
    publicCatalog(await maomaoCloudSkillService.syncCatalog())
  );
  ipcMain.handle(
    "maomaoCloudSkills:loadRuntimeSkills",
    async (_event, input: unknown) =>
      CloudSkillDiscoverySchema.parse(
        await maomaoCloudSkillService.readRuntimeSkills(
          CloudSkillSelectionSchema.parse(input).skillIds
        )
      )
  );
}
